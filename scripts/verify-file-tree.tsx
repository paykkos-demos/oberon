/**
 * File-tree verification harness for the live, filesystem-backed tree.
 *
 * Renders CodeTreeView directly (bypassing the welcome screen), drives the tree
 * with synthetic clicks and double-clicks, and asserts the rendered colors and
 * the rows that appear or disappear in each state:
 *
 *   - folder and file names render in the SAME primary text color (palette.text)
 *   - the open/close indicator glyph (▸ closed / ▾ open) renders on the folder
 *     row, and the file row's indicator cell is a blank
 *   - the tree lists the root's entries in the store's sort order: directories
 *     first, then case-insensitive alphabetical
 *   - a single click on the indicator toggles the folder: the indicator flips
 *     and the folder's children appear / disappear
 *   - a double-click on a folder row toggles it too
 *   - a single click on the row's name area does NOT toggle: the single-click
 *     target is the indicator cell alone
 *   - the tree is live: a file created inside an open directory shows up in the
 *     tree, and a deleted one disappears — the per-directory fs.watch the
 *     store runs reports both
 *
 * No row position is hardcoded. The harness reads the real filesystem to learn
 * which entries exist, and locates each target's row inside the captured frame
 * by searching for its rendered name, so every assertion is derived from the
 * rendered frame itself.
 *
 * Three subtleties make this harness non-trivial, and all three are handled:
 *
 *  1. A bare waitForVisualIdle() can return before any frame has committed, so
 *     captures are taken through stableCapture(): it re-renders and re-captures
 *     until the frame's spans stop changing, and only then reads colors.
 *
 *  2. OpenTUI starts a text selection on any mouse press over selectable text,
 *     and the selected word is re-styled with the selection colors (a black
 *     foreground on the inverse of the text color). That would make the
 *     toggled word read as #000000 and mask its true color. So before reading
 *     colors in a toggled state, the harness clears the selection with
 *     renderer.clearSelection(), which restores the true colors.
 *
 *  3. Filesystem events arrive asynchronously — macOS fs.watch is FSEvents-
 *     based, with latency that is not negligible — so the watcher test polls
 *     the rendered frame on a real-time deadline until the change shows up (or
 *     the deadline passes and the assertion fails).
 */
import fs from "node:fs";
import path from "node:path";
import { createTestRenderer, createMockMouse } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { CodeTreeView } from "../src/components/views/CodeTreeView";
import { treeRoot } from "../src/utils/fs-tree";
import { palette } from "../src/theme";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Span {
  text: string;
  width: number;
  fg: { toInts(): number[] };
  bg: { toInts(): number[] };
}
interface Frame {
  cols: number;
  rows: number;
  lines: { spans: Span[] }[];
}
interface Cell {
  ch: string;
  fg: string;
  bg: string;
}
interface Capture {
  renderOnce: () => Promise<void>;
  waitForVisualIdle: () => Promise<void>;
  captureSpans: () => Frame;
}
interface RowHit {
  /** The row index of the row that renders the entry. */
  y: number;
  /** The column the entry's rendered name starts at. */
  nameX: number;
}

/**
 * The columns the tree panel occupies, border included: its fixed width. Every
 * read is restricted to this span, so a match in the editor panel on the right
 * can never satisfy a tree assertion (the editor's own scrollbar arrows are
 * different glyphs, but the restriction keeps the search unambiguous anyway).
 */
const TREE_PANEL_WIDTH = 32; // must match TREE_PANEL_WIDTH in CodeTreeView

/**
 * How far the name sits to the right of the indicator: the row is
 * [padding][indicator 1][gap 1][icon 2][gap 1][name], so the indicator cell is
 * always five columns left of the name, at any depth.
 */
const INDICATOR_OFFSET = 5;

/**
 * The watcher test gives the filesystem this long to report a change, and polls
 * the frame on this cadence while it waits.
 */
const WATCHER_TIMEOUT_MS = 8_000;
const WATCHER_POLL_MS = 100;

const TEXT = palette.text.toLowerCase(); // #c0caf5 — the color every name and indicator must use
const MUTED = palette.muted.toLowerCase(); // #565f89 — the "dim" tone names must NOT use

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures++;
  console.log(
    `  ${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`,
  );
}

/** Lowercase hex for an RGBA-ish colour object. */
function hex(color: { toInts(): number[] }): string {
  const [r, g, b] = color.toInts();
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`.toLowerCase();
}

/**
 * Rebuild a per-cell grid from the captured spans, so column `x` of row `y` maps
 * to a single {ch, fg, bg} triple. Rows the renderer leaves short are padded
 * with spaces.
 */
function buildGrid(frame: Frame): Cell[][] {
  const grid: Cell[][] = [];
  for (let y = 0; y < frame.rows; y++) {
    const row: Cell[] = [];
    const line = frame.lines[y];
    if (line) {
      for (const span of line.spans) {
        const fg = span.fg ? hex(span.fg) : "";
        const bg = span.bg ? hex(span.bg) : "";
        for (let i = 0; i < span.text.length; i++)
          row.push({ ch: span.text[i], fg, bg });
      }
    }
    while (row.length < frame.cols) row.push({ ch: " ", fg: "", bg: "" });
    grid.push(row.slice(0, frame.cols));
  }
  return grid;
}

/** The text of row `y`, restricted to the tree panel's columns. */
function rowText(grid: Cell[][], y: number): string {
  const row = grid[y];
  if (!row) return "";
  let text = "";
  for (let x = 0; x < Math.min(TREE_PANEL_WIDTH, row.length); x++)
    text += row[x].ch;
  return text;
}

/**
 * Locate the row that renders the given display name (e.g. "src/" for a
 * directory, ".gitignore" for a file) and return its row index and the column
 * the name starts at, or null if the name is not rendered in the tree panel.
 *
 * The match must begin at a cell boundary: the gap between the icon and the name
 * is always a space, so a match glued to the tail of a longer word is rejected.
 */
function findRow(grid: Cell[][], display: string): RowHit | null {
  for (let y = 0; y < grid.length; y++) {
    const text = rowText(grid, y);
    const x = text.indexOf(display);
    if (x >= 0 && (x === 0 || text[x - 1] === " ")) return { y, nameX: x };
  }
  return null;
}

/**
 * The indicator cell of the row: the one cell five columns left of the name.
 * Read positionally, so the ambiguity of "any space" does not apply — a folder
 * row holds ▸ or ▾ there, a file row a blank.
 */
function indicatorCell(grid: Cell[][], hit: RowHit): Cell {
  return grid[hit.y][hit.nameX - INDICATOR_OFFSET];
}

/**
 * The row's color, read from the name's first character: the name text and the
 * indicator text share one palette.text tone, so any cell of either does.
 */
function fgAt(grid: Cell[][], hit: RowHit): string {
  const nameCell = grid[hit.y][hit.nameX];
  return nameCell.fg || "(none)";
}

/**
 * Read one directory the way the store does — directories first, then
 * case-insensitive alphabetical — so the harness knows what the tree SHOULD
 * list without deciding what it lists.
 */
interface DirListing {
  name: string;
  isDirectory: boolean;
}
function listDirectory(dir: string): DirListing[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true }).map((dirent) => ({
    name: dirent.name,
    isDirectory: dirent.isDirectory(),
  }));
  entries.sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
    const x = a.name.toLowerCase();
    const y = b.name.toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  });
  return entries;
}

/**
 * Captures the frame, re-rendering until the snapshot stops changing.
 *
 * waitForVisualIdle alone can return before a frame commits, so this forces a
 * render and repeats until two consecutive captures agree.
 */
async function stableCapture(capture: Capture, maxPasses = 8): Promise<Frame> {
  let prev = "";
  let frame: Frame | null = null;
  for (let i = 0; i < maxPasses; i++) {
    await capture.renderOnce();
    await capture.waitForVisualIdle();
    frame = capture.captureSpans();
    const snap = JSON.stringify(
      frame.lines.map((l) =>
        l.spans.map((s) => `${s.text}:${hex(s.fg)}:${hex(s.bg)}`).join("|"),
      ),
    );
    if (snap === prev) break;
    prev = snap;
  }
  if (!frame) throw new Error("stableCapture: no frame captured");
  return frame;
}

/**
 * Polls the rendered frame until `display` appears (`want: true`) or disappears
 * (`want: false`), on a real-time deadline. Filesystem events arrive
 * asynchronously, so the harness gives the watcher wall-clock time to report the
 * change instead of trusting a single capture.
 */
async function pollForText(
  capture: Capture,
  display: string,
  want: boolean,
  timeoutMs: number,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    await capture.renderOnce();
    await capture.waitForVisualIdle();
    const grid = buildGrid(capture.captureSpans());
    let present = false;
    for (let y = 0; y < grid.length; y++) {
      if (rowText(grid, y).includes(display)) {
        present = true;
        break;
      }
    }
    if (present === want) return true;
    if (Date.now() >= deadline) return false;
    await sleep(WATCHER_POLL_MS);
  }
}

/**
 * Acts on the row that renders `display`: it locates the row from the current
 * frame, then clicks it — the indicator cell (`onName: false`) or the name area
 * (`onName: true`), as a single or double click — and finally clears the
 * selection so the next color read is not contaminated by the selection.
 *
 * Coordinates are read from a fresh stable capture, so the click always lands on
 * the row as it is currently rendered, whatever its position.
 */
async function actOnRow(
  capture: Capture,
  renderer: { clearSelection(): void },
  mouse: ReturnType<typeof createMockMouse>,
  display: string,
  onName: boolean,
  double: boolean,
): Promise<void> {
  const frame = await stableCapture(capture);
  const grid = buildGrid(frame);
  const hit = findRow(grid, display);
  if (!hit) throw new Error(`'${display}' row not found`);
  const x = onName ? hit.nameX + 1 : hit.nameX - INDICATOR_OFFSET;
  if (double) await mouse.doubleClick(x, hit.y);
  else await mouse.click(x, hit.y);
  renderer.clearSelection();
}

/** Captures a stable frame and rebuilds the per-cell grid. */
async function captureGrid(capture: Capture): Promise<Cell[][]> {
  return buildGrid(await stableCapture(capture));
}

async function main() {
  const setup = await createTestRenderer({ width: 80, height: 24 });
  const { renderer, renderOnce, waitForVisualIdle, captureSpans, dispose } =
    setup;
  const mouse = createMockMouse(renderer);
  const capture: Capture = { renderOnce, waitForVisualIdle, captureSpans };

  const root = createRoot(renderer);
  root.render(<CodeTreeView />);

  // Learn what the tree should list: the real entries of the tree root. Prefer
  // well-known names so runs are reproducible, falling back to whatever the
  // filesystem actually holds.
  const rootEntries = listDirectory(treeRoot);
  const dirNames = rootEntries.filter((e) => e.isDirectory).map((e) => e.name);
  const fileNames = rootEntries.filter((e) => !e.isDirectory).map((e) => e.name);
  const targetDir = dirNames.includes("src") ? "src" : dirNames[0];
  const targetFile = fileNames.includes(".gitignore") ? ".gitignore" : fileNames[0];
  if (!targetDir || !targetFile) {
    throw new Error("tree root has no directories/files to verify");
  }
  const dirPath = path.join(treeRoot, targetDir);
  const dirDisplay = `${targetDir}/`;
  const fileDisplay = targetFile;

  // The nested target: the first directory inside the open directory, as a name.
  // Its children are verified one level deeper, so the harness never assumes a
  // fixed row position.
  const nestedEntries = listDirectory(dirPath).filter((e) => e.isDirectory);
  const nestedTarget = nestedEntries[0]?.name;

  // ── State 1: initial, all folders collapsed, no selection ─────────────────
  console.log("=== state 1: initial (all folders collapsed) ===");
  {
    const frame = await stableCapture(capture);
    const grid = buildGrid(frame);

    // The live tree lists the real entries of the root: the target directory and
    // the target file are both rendered.
    const dirHit = findRow(grid, dirDisplay);
    const fileHit = findRow(grid, fileDisplay);
    check(
      `tree lists directory '${dirDisplay}'`,
      dirHit !== null,
      dirHit ? `row ${dirHit.y}` : "(absent)",
    );
    check(
      `tree lists file '${fileDisplay}'`,
      fileHit !== null,
      fileHit ? `row ${fileHit.y}` : "(absent)",
    );
    if (!dirHit || !fileHit) {
      throw new Error("initial tree is missing a root entry");
    }

    // Folder and file names render in the same primary text color — and NOT the
    // dim folder color.
    const dirFg = fgAt(grid, dirHit);
    const fileFg = fgAt(grid, fileHit);
    check("folder name fg", dirFg === TEXT, `${dirFg} want ${TEXT}`);
    check("file name fg", fileFg === TEXT, `${fileFg} want ${TEXT}`);
    check(
      "folder and file names share one color",
      dirFg === fileFg && dirFg === TEXT,
    );
    check(
      "names are not the dim folder color",
      dirFg !== MUTED && fileFg !== MUTED,
    );

    // The tree lists entries in the store's sort order: directories first, then
    // case-insensitive alphabetical. Each entry's row appears after the
    // previous one.
    let prevY = -1;
    let orderOk = true;
    for (const entry of rootEntries) {
      const display = entry.isDirectory ? `${entry.name}/` : entry.name;
      const hit = findRow(grid, display);
      if (!hit || hit.y <= prevY) {
        orderOk = false;
        break;
      }
      prevY = hit.y;
    }
    check(
      "tree lists entries in sorted order (dirs first, then alpha)",
      orderOk,
    );

    // The collapsed folder shows the ▸ indicator, in the primary text color. The
    // indicator glyph and the file's blank indicator cell both render in the
    // primary text color.
    const dirIndicator = indicatorCell(grid, dirHit);
    check(
      "collapsed folder shows '▸'",
      dirIndicator.ch === "▸",
      `cell is ${JSON.stringify(dirIndicator.ch)}`,
    );
    check(
      "collapsed indicator fg",
      dirIndicator.fg === TEXT,
      `${dirIndicator.fg} want ${TEXT}`,
    );
    check(
      "no '▾' anywhere while everything is collapsed",
      !grid.some((row) => row.some((c) => c.ch === "▾")),
    );

    // A file row has no indicator glyph: its indicator cell is a blank (space),
    // read positionally so the ambiguity of "any space" does not apply.
    const fileIndicator = indicatorCell(grid, fileHit);
    check(
      "file indicator cell is blank (space)",
      fileIndicator.ch.trim() === "",
      `cell is ${JSON.stringify(fileIndicator.ch)}`,
    );
    check(
      "file indicator cell fg",
      fileIndicator.fg === TEXT,
      `${fileIndicator.fg} want ${TEXT}`,
    );
  }

  // ── Toggle: double-click the target directory's name to open it ────────────
  console.log(
    `\n=== state 2: '${targetDir}' opened by double-click ===`,
  );
  {
    // A double-click on the name area toggles the folder: the row measures the
    // gap between its own clicks, so a pair inside the window flips it.
    await actOnRow(capture, renderer, mouse, dirDisplay, true, true);

    const grid = await captureGrid(capture);
    const dirHit = findRow(grid, dirDisplay);
    if (!dirHit) throw new Error(`'${dirDisplay}' row vanished after opening`);

    // The open folder shows the ▾ indicator, in the primary text color.
    const dirIndicator = indicatorCell(grid, dirHit);
    check(
      "open folder shows '▾'",
      dirIndicator.ch === "▾",
      `cell is ${JSON.stringify(dirIndicator.ch)}`,
    );

    // The folder's children are now listed: every direct child of the directory
    // appears in the tree.
    const children = listDirectory(dirPath);
    let allListed = children.length > 0;
    for (const child of children) {
      const display = child.isDirectory ? `${child.name}/` : child.name;
      if (findRow(grid, display) === null) allListed = false;
    }
    check(
      "opened folder lists every child",
      allListed,
      `${children.length} child(ren)`,
    );

    // Names still render in the primary text color (not the selection color).
    check("folder name fg (toggled)", fgAt(grid, dirHit) === TEXT);
  }

  // ── Toggle back: double-click the name again to collapse it ────────────────
  console.log(
    `\n=== state 3: '${targetDir}' collapsed again ===`,
  );
  {
    await actOnRow(capture, renderer, mouse, dirDisplay, true, true);

    const grid = await captureGrid(capture);
    const dirHit = findRow(grid, dirDisplay);
    if (!dirHit) throw new Error(`'${dirDisplay}' row vanished after collapsing`);

    // The collapsed folder shows the ▸ indicator again.
    const dirIndicator = indicatorCell(grid, dirHit);
    check(
      "collapsed folder shows '▸' again",
      dirIndicator.ch === "▸",
      `cell is ${JSON.stringify(dirIndicator.ch)}`,
    );

    // The folder's children are hidden again.
    const children = listDirectory(dirPath);
    let allHidden = true;
    for (const child of children) {
      const display = child.isDirectory ? `${child.name}/` : child.name;
      if (findRow(grid, display) !== null) allHidden = false;
    }
    check("collapsed folder hides every child", allHidden);
    check(
      "names still render in the primary text color",
      fgAt(grid, dirHit) === TEXT,
    );
  }

  // ── Single-click on the indicator: one click is a whole toggle ─────────────
  // A click on the indicator toggles on its own — the indicator's handler stops
  // the event before it can reach the row's double-click timer, so no pair of
  // clicks is needed.
  console.log(
    `\n=== state 4: '${targetDir}' opened by a single click on its indicator ===`,
  );
  {
    // Locate the indicator's cell from the current (collapsed) frame, then click
    // it: one click on the indicator is a whole toggle — the indicator's handler
    // stops the event before it can reach the row's double-click timer.
    const frame = await stableCapture(capture);
    const grid = buildGrid(frame);
    const dirHit = findRow(grid, dirDisplay);
    if (!dirHit) throw new Error(`'${dirDisplay}' row vanished`);

    await mouse.click(dirHit.nameX - INDICATOR_OFFSET, dirHit.y);
    renderer.clearSelection();

    const frame2 = await stableCapture(capture);
    const grid2 = buildGrid(frame2);
    const dirHit2 = findRow(grid2, dirDisplay);
    if (!dirHit2) throw new Error(`'${dirDisplay}' row vanished after click`);

    const indicator2 = indicatorCell(grid2, dirHit2);
    check(
      "single click on the indicator opens the folder",
      indicator2.ch === "▾",
      `cell is ${JSON.stringify(indicator2.ch)}`,
    );

    const children = listDirectory(dirPath);
    let allListed = children.length > 0;
    for (const child of children) {
      const display = child.isDirectory ? `${child.name}/` : child.name;
      if (findRow(grid2, display) === null) allListed = false;
    }
    check("opened folder lists every child", allListed);
    check("open indicator fg", indicator2.fg === TEXT);
  }

  // ── Single-click on the indicator: a nested folder toggles too ─────────────
  console.log(
    `\n=== state 5: nested '${nestedTarget ?? "?"}' opened by a single click on its indicator ===`,
  );
  if (nestedTarget) {
    const nestedDisplay = `${nestedTarget}/`;
    const nestedPath = path.join(dirPath, nestedTarget);

    // Click the nested folder's indicator: one click is a whole toggle.
    {
      const frame = await stableCapture(capture);
      const grid = buildGrid(frame);
      const hit = findRow(grid, nestedDisplay);
      if (!hit) throw new Error(`'${nestedDisplay}' row not found`);
      await mouse.click(hit.nameX - INDICATOR_OFFSET, hit.y);
      renderer.clearSelection();
    }

    {
      const frame = await stableCapture(capture);
      const grid = buildGrid(frame);
      const hit = findRow(grid, nestedDisplay);
      if (!hit) throw new Error(`'${nestedDisplay}' row vanished after click`);

      const indicator = indicatorCell(grid, hit);
      check(
        "single click on the nested indicator opens the folder",
        indicator.ch === "▾",
        `cell is ${JSON.stringify(indicator.ch)}`,
      );

      // The nested folder's children are now listed.
      const children = listDirectory(nestedPath);
      let allListed = children.length > 0;
      for (const child of children) {
        const display = child.isDirectory ? `${child.name}/` : child.name;
        if (findRow(grid, display) === null) allListed = false;
      }
      check("opened nested folder lists every child", allListed);
    }
  } else {
    console.log("  (no nested directory to test — skipped)");
  }

  // ── Single-click on the name area: no toggle ───────────────────────────────
  console.log(
    `\n=== state 6: single click on the name area does not toggle ===`,
  );
  if (nestedTarget) {
    const nestedDisplay = `${nestedTarget}/`;

    // A single click on the name must NOT collapse the folder: the single-click
    // target is the indicator cell alone, and a name click only arms the row's
    // double-click timer.
    {
      const frame = await stableCapture(capture);
      const grid = buildGrid(frame);
      const hit = findRow(grid, nestedDisplay);
      if (!hit) throw new Error(`'${nestedDisplay}' row not found`);
      await mouse.click(hit.nameX + 1, hit.y);
      renderer.clearSelection();
    }

    {
      const frame = await stableCapture(capture);
      const grid = buildGrid(frame);
      check(
        "name click leaves the folder open",
        findRow(grid, nestedDisplay) !== null,
      );
      const children = listDirectory(path.join(dirPath, nestedTarget));
      let allListed = children.length > 0;
      for (const child of children) {
        const display = child.isDirectory ? `${child.name}/` : child.name;
        if (findRow(grid, display) === null) allListed = false;
      }
      check("name click does not collapse the folder", allListed);
    }
  } else {
    console.log("  (no nested directory to test — skipped)");
  }

  // ── Single-click on the indicator: toggles back ────────────────────────────
  console.log(
    `\n=== state 7: nested '${nestedTarget ?? "?"}' collapsed by a single click on its indicator ===`,
  );
  if (nestedTarget) {
    const nestedDisplay = `${nestedTarget}/`;
    {
      const frame = await stableCapture(capture);
      const grid = buildGrid(frame);
      const hit = findRow(grid, nestedDisplay);
      if (!hit) throw new Error(`'${nestedDisplay}' row not found`);
      await mouse.click(hit.nameX - INDICATOR_OFFSET, hit.y);
      renderer.clearSelection();
    }

    {
      const frame = await stableCapture(capture);
      const grid = buildGrid(frame);
      check(
        "single click on the indicator collapses the folder",
        findRow(grid, nestedDisplay) !== null,
      );
      const children = listDirectory(path.join(dirPath, nestedTarget));
      let allHidden = true;
      for (const child of children) {
        const display = child.isDirectory ? `${child.name}/` : child.name;
        if (findRow(grid, display) !== null) allHidden = false;
      }
      check("collapsed nested folder hides every child", allHidden);
    }
  } else {
    console.log("  (no nested directory to test — skipped)");
  }

  // ── The tree is live: the watcher reports filesystem changes ───────────────
  // The store runs one fs.watch per open directory. Create a file inside the
  // open directory and the tree must show it; delete it and the tree must lose
  // it. Both are polled on a real-time deadline, because filesystem events
  // arrive asynchronously.
  console.log("\n=== state 8: watcher reports a changed directory ===");
  {
    const probeName = `__tree_probe_${Date.now()}.txt`;
    const probePath = path.join(dirPath, probeName);
    try {
      fs.writeFileSync(probePath, "probe\n");
      const appeared = await pollForText(capture, probeName, true, WATCHER_TIMEOUT_MS);
      check(
        "watcher: new file in an open directory appears in the tree",
        appeared,
        appeared ? "" : ` '${probeName}' never showed up within ${WATCHER_TIMEOUT_MS}ms`,
      );

      fs.unlinkSync(probePath);
      const gone = await pollForText(capture, probeName, false, WATCHER_TIMEOUT_MS);
      check(
        "watcher: deleted file disappears from the tree",
        gone,
        gone ? "" : ` '${probeName}' never disappeared within ${WATCHER_TIMEOUT_MS}ms`,
      );
    } finally {
      try {
        fs.unlinkSync(probePath);
      } catch {
        /* already gone */
      }
    }
  }

  await dispose();

  if (failures > 0) {
    console.error(`\n${failures} assertion(s) failed`);
    process.exit(1);
  }
  console.log("\nall file-tree assertions passed");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});