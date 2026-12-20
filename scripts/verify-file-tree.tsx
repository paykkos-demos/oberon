/**
 * File-tree verification harness for the live, filesystem-backed tree.
 *
 * Renders CodeTreeView directly (bypassing the welcome screen), drives the tree
 * with synthetic clicks and double-clicks and synthetic keypresses, and asserts
 * the rendered colors and the rows that appear or disappear in each state:
 *
 *   - folder and file names render in the SAME primary text color (palette.text)
 *     when their row is not the cursor
 *   - the cursor row's name and indicator render in the accent tone (palette.
 *     accent), a foreground channel of its own, independent of the selection
 *   - the open/close indicator glyph (▸ closed / ▾ open) renders on the folder
 *     row, and the file row's indicator cell is a blank
 *   - the tree lists the root's entries in the store's sort order: directories
 *     first, then case-insensitive alphabetical
 *   - a single click on the indicator toggles the folder: the indicator flips
 *     and the folder's children appear / disappear
 *   - a double-click on a folder row toggles it too
 *   - a single click on the row's name area does NOT toggle: the single-click
 *     target is the indicator cell alone
 *   - selection: a plain click on the row's name area selects the row, painting it
 *     on the raised hover surface, and a shift+click extends the selection from
 *     the anchor as a range inclusive of every row it spans; a plain click on
 *     another row collapses a multi-selection; a ctrl+click toggles the row's
 *     membership — adding an unselected row or removing a selected one — and
 *     moves the anchor to the toggled row
 *   - keyboard: the arrows move the cursor and leave the selection alone; Space
 *     toggles the cursor row's membership; v extends the range from the anchor;
 *     a selects all; Escape clears; Enter activates the cursor row (a directory
 *     toggles, a file opens); Home/End jump to the first/last row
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
import {
  createTestRenderer,
  createMockMouse,
  createMockKeys,
  KeyCodes,
  MouseButtons,
} from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { CodeTreeView } from "../src/components/views/CodeTreeView";
import { treeRoot } from "../src/utils/fs-tree";
import { useTreeStore } from "../src/store/tree";
import { useSelectionStore } from "../src/store/selection";
import {
  CONTEXT_MENU_ITEMS,
  useContextMenuStore,
} from "../src/store/context-menu";
import { isExcluded } from "../src/config";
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

/**
 * How long the harness waits for the reconciler to commit the frame a keypress
 * produced before it reads the next row. The mock keys emit synchronously — the
 * selection store is updated inside the emit — but the React re-render that paints
 * the new state is batched and async, so a settle between presses gives the
 * reconciler time to commit before the assertion reads the frame.
 */
const KEY_SETTLE_MS = 30;

const TEXT = palette.text.toLowerCase(); // #c0caf5 — the name color of an unselected, non-cursor row
const MUTED = palette.muted.toLowerCase(); // #565f89 — the "dim" tone an ignored entry's name uses
const ACCENT = palette.accent.toLowerCase(); // #7aa2f7 — the cursor's channel: the name and indicator of the row the keyboard is on
const SELECTED_BG = palette.surfaceHover.toLowerCase(); // #2a2f45 — the raised hover surface a selected row sits on
const SURFACE_BG = palette.surfaceFocus.toLowerCase(); // #1f2335 — the focused panel's own surface, an unselected row's bg

// The context menu's own tones, read from the same palette. The highlighted
// option paints on the raised hover surface (the selection's own highlight) with a
// bright label, the same two tones a selected row carries; the rest sit on the
// menu's own surface with a dim label.
const MENU_SURFACE = palette.panel.toLowerCase(); // #16161e — the menu's surface, a non-highlighted option's bg
const MENU_DIM = palette.textDim.toLowerCase(); // #a9b1d6 — the label tone of a non-highlighted option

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
 * Locate the row that renders the given display name (e.g. "src" for a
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
 * Read one directory the way the store does — apply the config's exclusion rules,
 * then directories first, then case-insensitive alphabetical — so the harness knows
 * what the tree SHOULD list without deciding what it lists. An entry an enabled
 * rule matches is no row at all, exactly as in the store's snapshot, so the harness
 * never expects an excluded entry (such as `.git`) to render.
 */
interface DirListing {
  name: string;
  isDirectory: boolean;
}
function listDirectory(dir: string): DirListing[] {
  const entries = fs
    .readdirSync(dir, { withFileTypes: true })
    .map((dirent) => {
      // The exclusion rules match the path relative to the tree root, `/`-separated,
      // the same domain the store's snapshot uses, so an entry is hidden only when
      // the rules hide it — never by the raw listing alone.
      const relPath = path
        .relative(treeRoot, path.join(dir, dirent.name))
        .split(path.sep)
        .join("/");
      return { name: dirent.name, isDirectory: dirent.isDirectory(), hidden: isExcluded(relPath) };
    })
    .filter((entry) => !entry.hidden);
  entries.sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
    const x = a.name.toLowerCase();
    const y = b.name.toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  });
  return entries.map(({ name, isDirectory }) => ({ name, isDirectory }));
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

/**
 * The row's surface, read from the name's first character: the name text sits on
 * the row's own background, the selection's highlight when selected, the panel's
 * surface when not. The icon cells are deliberately NOT read — the icon is a PNG
 * composited on the surface, so its cells report the glyph's own pixels (a color
 * of its own, unrelated to the selection), while the name's background is always
 * the surface the selection paints.
 */
function bgAt(grid: Cell[][], hit: RowHit): string {
  const nameCell = grid[hit.y][hit.nameX];
  return nameCell.bg || "(none)";
}

/**
 * Acts on the row that renders `display` by clicking its NAME area — the text,
 * not the indicator or the icon — with the given modifier keys, and finally
 * clears the native text selection so the next color read is not contaminated.
 *
 * Coordinates are read from a fresh stable capture, so the click always lands on
 * the row as it is currently rendered, whatever its position. A plain click
 * selects the row; a shift+click extends the selection from the anchor; a
 * ctrl+click toggles the row's membership in the selection.
 */
async function clickName(
  capture: Capture,
  renderer: { clearSelection(): void },
  mouse: ReturnType<typeof createMockMouse>,
  display: string,
  modifiers: { shift?: boolean; ctrl?: boolean },
): Promise<void> {
  const frame = await stableCapture(capture);
  const grid = buildGrid(frame);
  const hit = findRow(grid, display);
  if (!hit) throw new Error(`'${display}' row not found`);
  const x = hit.nameX + 1;
  await mouse.click(x, hit.y, 0, { modifiers });
  renderer.clearSelection();
}

/**
 * Puts the tree back into a known, fully-visible state before a keyboard state
 * runs: every open directory is closed, so the visible rows are exactly the root's
 * entries; the selection store is reset to its initial state — no selection, no
 * anchor, no cursor; and the context menu is closed, so no state starts from
 * whatever the previous state left behind.
 *
 * The tree store is written through its own `toggle` action (the same action a
 * click uses), the selection store through `setState` — because the store has no
 * single action that both empties the selection and clears the cursor and the
 * anchor at once — and the context menu through its own `closeMenu` action.
 */
async function resetTree(capture: Capture): Promise<void> {
  closeMenu();
  const { openPaths } = useTreeStore.getState();
  for (const dir of openPaths) useTreeStore.getState().toggle(dir);
  useSelectionStore.setState({
    selectedPaths: new Set<string>(),
    cursorPath: null,
    anchorPath: null,
  });
  await stableCapture(capture);
}

/**
 * The visible rows, in the order the panel lists them, read from the tree store —
 * the single source of truth the view and the panel both read, and the only place
 * that knows the exclusion rules (an excluded directory such as `.git` is no row at
 * all, so the harness's own unfiltered listing would be off by every hidden entry).
 *
 * The cursor walks this domain, one row per arrow press, and a range selection grows
 * over it, so the keyboard states assert against exactly the order the panel paints.
 */
function visiblePaths(): string[] {
  return useTreeStore.getState().entries.map((e) => e.path);
}

/**
 * Presses a sequence of keys in order, waiting for the renderer to settle between
 * presses, and returns the stable frame's grid after the last one.
 *
 * The mock keys emit synchronously — the key handler runs, and the selection store
 * is updated, inside the emit — but the React re-render that paints the new state
 * is batched and async. A short settle after each press, and a stable capture after
 * the last, give the reconciler time to commit the frame the keys produced, so the
 * assertion reads the row as the keys left it rather than as it was before.
 */
async function pressSequence(
  keys: ReturnType<typeof createMockKeys>,
  keyList: string[],
  capture: Capture,
): Promise<Cell[][]> {
  for (const key of keyList) {
    keys.pressKey(key);
    await sleep(KEY_SETTLE_MS);
  }
  return captureGrid(capture);
}

/**
 * The context-menu states.
 *
 * The menu is a modal overlay anchored at the pointer, so the harness drives it
 * the way a user does: a right-click on a row opens it over the selection, the
 * arrows move the highlight, Enter or a click on an option activates it, and
 * Escape or a click on the backdrop closes it. Every state reads the menu's
 * rendered colors from the grid and the menu's state from the store, so each
 * assertion is derived from the rendered frame itself.
 *
 * The menu's geometry is computed the way the element computes it — anchored at
 * the pointer, pulled back the least that fits so it never hangs off the edge of
 * the screen — and the option's row is read from the grid at that position.
 */

/** The terminal's cell grid, the domain the menu's anchor and geometry live in. */
const TERM_WIDTH = 80;
const TERM_HEIGHT = 24;

interface MenuGeometry {
  /** The row the menu's top border sits on. */
  top: number;
  /** The column the menu's left border sits on. */
  left: number;
  /** The menu's width, border and padding included. */
  width: number;
  /** The menu's height, border included. */
  height: number;
}

/**
 * The menu's geometry, computed exactly the way the element computes it: the menu
 * is anchored at the pointer, but it never hangs off the edge of the screen, so it
 * is pulled back the least that fits. The menu's height is its options plus its
 * border, and its width is decided by the longest label, the same two numbers the
 * element reads from the options themselves.
 */
function menuGeometry(anchor: { x: number; y: number }): MenuGeometry {
  const height = CONTEXT_MENU_ITEMS.length + 2;
  const width =
    Math.max(...CONTEXT_MENU_ITEMS.map((item) => item.label.length)) + 4;
  return {
    top: Math.max(0, Math.min(anchor.y, TERM_HEIGHT - height)),
    left: Math.max(0, Math.min(anchor.x, TERM_WIDTH - width)),
    width,
    height,
  };
}

/**
 * The option the menu renders at the given index, read from the rendered frame.
 *
 * The option's surface (bg) is the option box's own background — the raised hover
 * surface when highlighted, the menu's surface otherwise — and the label's
 * foreground (fg) is the label's tone, the bright primary text when highlighted,
 * the dim secondary tone otherwise. Both are read from the label's first character,
 * which carries the option's surface beneath it and the label's tone.
 */
interface MenuOption {
  /** The option's label, as rendered. */
  label: string;
  /** The option's surface: the option box's background. */
  bg: string;
  /** The label's tone: the option's label color. */
  fg: string;
}
function readMenuOption(grid: Cell[][], index: number): MenuOption {
  const { anchor } = useContextMenuStore.getState();
  const empty: MenuOption = { label: "", bg: "(none)", fg: "(none)" };
  if (!anchor) return empty;
  const { top, left } = menuGeometry(anchor);
  const row = grid[top + 1 + index];
  if (!row) return empty;
  // The option box's surface fills its row, read from the label's first character.
  const labelX = left + 2;
  const first = row[labelX];
  const bg = first ? first.bg || "(none)" : "(none)";
  // The label's text and tone: read the option box's row, collecting the
  // non-space characters from the option box's left edge. The labels carry no
  // spaces, so the first run of non-space cells is the label itself.
  let label = "";
  let fg = "(none)";
  for (let x = labelX; x < row.length; x++) {
    const ch = row[x].ch;
    if (ch === " ") break;
    label += ch;
    if (fg === "(none)") fg = row[x].fg || "(none)";
  }
  return { label, bg, fg };
}

/**
 * Right-clicks the row that renders `display`: it locates the row from the current
 * frame, then right-clicks it — the indicator cell (`onName: false`) or the name
 * area (`onName: true`) — and finally clears the native text selection so the next
 * color read is not contaminated.
 *
 * A right-click on a row reports the context-menu gesture with the pointer's
 * position, and the view turns that into an open menu over the selection. The
 * coordinates are read from a fresh stable capture, so the click always lands on
 * the row as it is currently rendered, whatever its position.
 *
 * The click's own position is returned, the cell the pointer landed on, so a state
 * can assert the menu is anchored exactly where the pointer was.
 */
async function rightClickRow(
  capture: Capture,
  renderer: { clearSelection(): void },
  mouse: ReturnType<typeof createMockMouse>,
  display: string,
  onName: boolean,
): Promise<{ x: number; y: number }> {
  const frame = await stableCapture(capture);
  const grid = buildGrid(frame);
  const hit = findRow(grid, display);
  if (!hit) throw new Error(`'${display}' row not found`);
  const x = onName ? hit.nameX + 1 : hit.nameX - INDICATOR_OFFSET;
  await mouse.click(x, hit.y, MouseButtons.RIGHT);
  renderer.clearSelection();
  return { x, y: hit.y };
}

/**
 * Puts the context menu back into a known, closed state before a state runs, so a
 * state starts from a clean slate rather than from whatever the previous state
 * left behind: the menu is closed, and its target, anchor, and highlight are reset.
 */
function closeMenu(): void {
  useContextMenuStore.getState().closeMenu();
}

/**
 * The cell the pointer must land on to act on the option at the given index.
 *
 * The option's row is computed the way the element computes it: the menu is
 * anchored at the pointer and pulled back the least that fits, and the option
 * boxes stack from the top border down. The column is safely inside the label —
 * two cells past its first character, well inside every option's box, whatever
 * the label's length — so the pointer always lands on the option, never on its
 * edge or on the border around it.
 */
function optionPos(index: number): { x: number; y: number } {
  const { anchor } = useContextMenuStore.getState();
  if (!anchor) return { x: 0, y: 0 };
  const { top, left } = menuGeometry(anchor);
  return { x: left + 4, y: top + 1 + index };
}

async function main() {
  const setup = await createTestRenderer({ width: 80, height: 24 });
  const { renderer, renderOnce, waitForVisualIdle, captureSpans, dispose } =
    setup;
  const mouse = createMockMouse(renderer);
  const keys = createMockKeys(renderer);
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
  const dirDisplay = targetDir;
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
      const display = entry.name;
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
      const display = child.name;
      if (findRow(grid, display) === null) allListed = false;
    }
    check(
      "opened folder lists every child",
      allListed,
      `${children.length} child(ren)`,
    );

    // The row the clicks landed on is the cursor row, so its name paints in the
    // accent tone — the cursor's own foreground channel, independent of the
    // selection. A row that is not the cursor keeps the primary text color.
    check("cursor row name fg is accent", fgAt(grid, dirHit) === ACCENT);
    const fileHit = findRow(grid, fileDisplay);
    check(
      "a non-cursor row keeps the primary text color",
      fileHit !== null && fgAt(grid, fileHit) === TEXT,
      fileHit ? `fg ${fgAt(grid, fileHit)} want ${TEXT}` : "(absent)",
    );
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
      const display = child.name;
      if (findRow(grid, display) !== null) allHidden = false;
    }
    check("collapsed folder hides every child", allHidden);
    // The row the clicks landed on is the cursor row, so its name paints in the
    // accent tone — the cursor's own foreground channel, independent of the
    // selection.
    check("cursor row name fg is accent", fgAt(grid, dirHit) === ACCENT);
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
      const display = child.name;
      if (findRow(grid2, display) === null) allListed = false;
    }
    check("opened folder lists every child", allListed);
    // The row the click landed on is the cursor row, so its indicator paints in
    // the accent tone — the cursor's own foreground channel, independent of the
    // selection.
    check("cursor row indicator fg is accent", indicator2.fg === ACCENT);
  }

  // ── Single-click on the indicator: a nested folder toggles too ─────────────
  console.log(
    `\n=== state 5: nested '${nestedTarget ?? "?"}' opened by a single click on its indicator ===`,
  );
  if (nestedTarget) {
    const nestedDisplay = nestedTarget;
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
        const display = child.name;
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
    const nestedDisplay = nestedTarget;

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
        const display = child.name;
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
    const nestedDisplay = nestedTarget;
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
        const display = child.name;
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
  //
  // The probe name must fit the panel's name column, or the row is rendered
  // truncated and the poll never sees it. At the target directory's depth the
  // column is 20 cells, so the name is a fixed prefix plus a base-36 timestamp
  // — unique per run and short enough to render in full.
  console.log("\n=== state 8: watcher reports a changed directory ===");
  {
    const probeName = `__tp_${Date.now().toString(36)}.txt`;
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

  // ── Selection: a plain click on the name area selects the row ───────────────
  // A plain click on a row selects it: the row's name area is painted on the
  // raised hover surface, brighter than either panel surface, so the selection
  // reads as a raised band across the row. The selection store owns the selected
  // paths, and the clicked row becomes the range anchor.
  //
  // The row's background is read from its NAME area, never its icon: the icon is
  // a PNG composited on the surface, so its cells report the glyph's own pixels,
  // while the name's background is always the surface the selection paints.
  console.log(
    "\n=== state 9: a plain click on the name area selects the row ===",
  );
  {
    await clickName(capture, renderer, mouse, "assets", {});
    const grid = await captureGrid(capture);
    const sel = useSelectionStore.getState();

    const assetsHit = findRow(grid, "assets");
    const blenderHit = findRow(grid, "blender");

    check(
      "a plain click paints the clicked row on the selection surface",
      assetsHit !== null && bgAt(grid, assetsHit) === SELECTED_BG,
      assetsHit ? `bg ${bgAt(grid, assetsHit)} want ${SELECTED_BG}` : "(absent)",
    );
    check(
      "an unselected row stays on the panel surface",
      blenderHit !== null && bgAt(grid, blenderHit) === SURFACE_BG,
      blenderHit
        ? `bg ${bgAt(grid, blenderHit)} want ${SURFACE_BG}`
        : "(absent)",
    );
    check(
      "the selection store holds exactly the clicked row",
      sel.selectedPaths.size === 1 &&
        sel.selectedPaths.has(path.join(treeRoot, "assets")),
      `[${[...sel.selectedPaths].join(", ")}]`,
    );
    check(
      "the clicked row becomes the range anchor",
      sel.anchorPath === path.join(treeRoot, "assets"),
      `anchor ${sel.anchorPath}`,
    );
  }

  // ── Selection: a shift+click extends the range from the anchor ──────────────
  // A shift+click extends the selection from the anchor to the clicked row, the
  // way Finder and VSCode do. The anchor never moves while the range is being
  // extended, so a second shift+click keeps growing from the ORIGINAL anchor, not
  // from the last row clicked.
  //
  // The anchor is 'assets' (set by the plain click in state 9). This shift+clicks
  // 'node_modules', two rows below it, so the range spans three rows — 'assets',
  // 'blender' and 'node_modules' — and the row between the anchor and the click
  // ('blender') is selected too: the range is inclusive of every row it spans.
  console.log(
    "\n=== state 10: a shift+click extends the selection from the anchor ===",
  );
  {
    await clickName(capture, renderer, mouse, "node_modules", { shift: true });
    const grid = await captureGrid(capture);
    const sel = useSelectionStore.getState();

    // The three rows of the range are selected: the anchor ('assets'), the row
    // between them ('blender'), and the clicked row ('node_modules').
    const assetsHit = findRow(grid, "assets");
    const blenderHit = findRow(grid, "blender");
    const nodeModulesHit = findRow(grid, "node_modules");

    check(
      "a shift+click keeps the anchor selected",
      assetsHit !== null && bgAt(grid, assetsHit) === SELECTED_BG,
      assetsHit ? `bg ${bgAt(grid, assetsHit)} want ${SELECTED_BG}` : "(absent)",
    );
    check(
      "a shift+click selects the clicked row",
      nodeModulesHit !== null && bgAt(grid, nodeModulesHit) === SELECTED_BG,
      nodeModulesHit
        ? `bg ${bgAt(grid, nodeModulesHit)} want ${SELECTED_BG}`
        : "(absent)",
    );
    check(
      "a shift+click selects every row between the anchor and the click",
      blenderHit !== null && bgAt(grid, blenderHit) === SELECTED_BG,
      blenderHit
        ? `bg ${bgAt(grid, blenderHit)} want ${SELECTED_BG}`
        : "(absent)",
    );
    check(
      "the range selection holds every row between the anchor and the click",
      sel.selectedPaths.size === 3 &&
        sel.selectedPaths.has(path.join(treeRoot, "assets")) &&
        sel.selectedPaths.has(path.join(treeRoot, "blender")) &&
        sel.selectedPaths.has(path.join(treeRoot, "node_modules")),
      `[${[...sel.selectedPaths].join(", ")}]`,
    );
    check(
      "the anchor does not move while the range is extended",
      sel.anchorPath === path.join(treeRoot, "assets"),
      `anchor ${sel.anchorPath}`,
    );
  }

  // ── Selection: a plain click collapses a multi-selection ────────────────────
  // A plain click on another row collapses the multi-selection to that one row,
  // the way Finder and VSCode do: the range is dropped, and the new row becomes
  // both the selection and the anchor.
  console.log(
    "\n=== state 11: a plain click collapses a multi-selection ===",
  );
  {
    await clickName(capture, renderer, mouse, ".gitignore", {});
    const grid = await captureGrid(capture);
    const sel = useSelectionStore.getState();

    const gitHit = findRow(grid, ".gitignore");
    const assetsHit = findRow(grid, "assets");

    check(
      "a plain click paints the clicked row on the selection surface",
      gitHit !== null && bgAt(grid, gitHit) === SELECTED_BG,
      gitHit ? `bg ${bgAt(grid, gitHit)} want ${SELECTED_BG}` : "(absent)",
    );
    check(
      "a plain click drops the previously selected rows",
      assetsHit !== null && bgAt(grid, assetsHit) === SURFACE_BG,
      assetsHit
        ? `bg ${bgAt(grid, assetsHit)} want ${SURFACE_BG}`
        : "(absent)",
    );
    check(
      "the selection store holds exactly the clicked row",
      sel.selectedPaths.size === 1 &&
        sel.selectedPaths.has(path.join(treeRoot, ".gitignore")),
      `[${[...sel.selectedPaths].join(", ")}]`,
    );
    check(
      "the clicked row becomes the new range anchor",
      sel.anchorPath === path.join(treeRoot, ".gitignore"),
      `anchor ${sel.anchorPath}`,
    );
  }

  // ── Keyboard: the arrows move the cursor and leave the selection alone ───────
  // The arrows walk the cursor through the visible rows, one row per press, and
  // never mark or unmark a row: moving the cursor is a pure navigation, the same
  // way the up and down arrows in Finder and VSCode move the focused row without
  // touching the selection. The cursor's row paints its name and indicator in the
  // accent tone, a foreground channel of its own, so the cursor reads differently
  // from a selection even when both land on the same row.
  console.log(
    "\n=== state 12: the arrows move the cursor and leave the selection alone ===",
  );
  {
    await resetTree(capture);
    // The visible rows, in the order the panel lists them: the store's sort, the
    // same domain the cursor walks.
    const visible = visiblePaths();
    // Two presses of down put the cursor on the second visible row.
    const grid = await pressSequence(keys, [KeyCodes.ARROW_DOWN, KeyCodes.ARROW_DOWN], capture);
    const sel = useSelectionStore.getState();

    const second = visible[1];
    const first = visible[0];
    const secondHit = findRow(grid, path.basename(second));
    const firstHit = findRow(grid, path.basename(first));

    check(
      "the store's cursor is the second visible row",
      sel.cursorPath === second,
      `cursor ${sel.cursorPath} want ${second}`,
    );
    check(
      "the cursor row's name paints in the accent tone",
      secondHit !== null && fgAt(grid, secondHit) === ACCENT,
      secondHit
        ? `fg ${fgAt(grid, secondHit)} want ${ACCENT}`
        : "(absent)",
    );
    check(
      "moving the cursor marks no row: the first row is not selected",
      firstHit !== null && bgAt(grid, firstHit) === SURFACE_BG,
      firstHit
        ? `bg ${bgAt(grid, firstHit)} want ${SURFACE_BG}`
        : "(absent)",
    );
    check(
      "moving the cursor leaves the selection empty",
      sel.selectedPaths.size === 0,
      `[${[...sel.selectedPaths].join(", ")}]`,
    );
  }

  // ── Keyboard: Space toggles the cursor row's membership ───────────────────────
  // Space marks or unmarks the row the cursor is on, without moving the cursor:
  // the cursor stays where the arrows put it, while the row's membership in the
  // selection flips. The toggled row also becomes the range anchor, the same way a
  // ctrl+click does — the action landed on that row, so that row is what the
  // selection is based on until the next range action.
  console.log(
    "\n=== state 13: Space toggles the cursor row's membership ===",
  );
  {
    await resetTree(capture);
    const visible = visiblePaths();
    // Two Downs walk the cursor to the second visible row; Space toggles it.
    const grid = await pressSequence(
      keys,
      [KeyCodes.ARROW_DOWN, KeyCodes.ARROW_DOWN, " "],
      capture,
    );
    const sel = useSelectionStore.getState();

    const second = visible[1];
    const first = visible[0];
    const secondHit = findRow(grid, path.basename(second));
    const firstHit = findRow(grid, path.basename(first));

    check(
      "Space selects the cursor row",
      sel.selectedPaths.has(second),
      `[${[...sel.selectedPaths].join(", ")}]`,
    );
    check(
      "a selected row paints on the selection surface",
      secondHit !== null && bgAt(grid, secondHit) === SELECTED_BG,
      secondHit
        ? `bg ${bgAt(grid, secondHit)} want ${SELECTED_BG}`
        : "(absent)",
    );
    check(
      "the row the cursor skipped is not selected",
      firstHit !== null && bgAt(grid, firstHit) === SURFACE_BG,
      firstHit
        ? `bg ${bgAt(grid, firstHit)} want ${SURFACE_BG}`
        : "(absent)",
    );
    check(
      "the cursor stays on the toggled row",
      sel.cursorPath === second,
      `cursor ${sel.cursorPath} want ${second}`,
    );
    check(
      "the toggled row becomes the range anchor",
      sel.anchorPath === second,
      `anchor ${sel.anchorPath} want ${second}`,
    );
  }

  // ── Keyboard: v extends the range from the anchor to the cursor ───────────────
  // v grows the selection from the anchor to the row the cursor is on, the way a
  // shift+click does, and the anchor never moves while the range is extended: a
  // second v keeps growing from the ORIGINAL anchor, not from the last row the
  // cursor visited. The row between the anchor and the cursor is selected too: the
  // range is inclusive of every row it spans.
  console.log(
    "\n=== state 14: v extends the range from the anchor ===",
  );
  {
    await resetTree(capture);
    const visible = visiblePaths();
    // Two Downs walk the cursor to the second row; Space anchors the range there.
    // Two more Downs walk the cursor to the fourth row; v grows the range from the
    // anchor (second row) to the cursor (fourth row), so the range spans three
    // rows and the row between them is selected too.
    const grid = await pressSequence(
      keys,
      [
        KeyCodes.ARROW_DOWN,
        KeyCodes.ARROW_DOWN,
        " ",
        KeyCodes.ARROW_DOWN,
        KeyCodes.ARROW_DOWN,
        "v",
      ],
      capture,
    );
    const sel = useSelectionStore.getState();

    const anchorRow = visible[1];
    const midRow = visible[2];
    const cursorRow = visible[3];
    const aboveRow = visible[0];
    const aboveHit = findRow(grid, path.basename(aboveRow));

    check(
      "v selects the anchor row",
      sel.selectedPaths.has(anchorRow),
      `[${[...sel.selectedPaths].join(", ")}]`,
    );
    check(
      "v selects the cursor row",
      sel.selectedPaths.has(cursorRow),
      `[${[...sel.selectedPaths].join(", ")}]`,
    );
    check(
      "v selects every row between the anchor and the cursor",
      sel.selectedPaths.has(midRow) &&
        sel.selectedPaths.has(anchorRow) &&
        sel.selectedPaths.has(cursorRow) &&
        sel.selectedPaths.size === 3,
      `[${[...sel.selectedPaths].join(", ")}]`,
    );
    check(
      "the row above the range is not selected",
      aboveHit !== null && bgAt(grid, aboveHit) === SURFACE_BG,
      aboveHit
        ? `bg ${bgAt(grid, aboveHit)} want ${SURFACE_BG}`
        : "(absent)",
    );
    check(
      "the anchor does not move while the range is extended",
      sel.anchorPath === anchorRow,
      `anchor ${sel.anchorPath} want ${anchorRow}`,
    );
    check(
      "the cursor is the row v extended to",
      sel.cursorPath === cursorRow,
      `cursor ${sel.cursorPath} want ${cursorRow}`,
    );
  }

  // ── Keyboard: a selects all visible rows ───────────────────────────────────────
  // a marks every visible row, leaving the anchor and the cursor where they are:
  // select-all is a blunt instrument that ignores the range, the same way the
  // command palette's "select all" does.
  console.log(
    "\n=== state 15: a selects all visible rows ===",
  );
  {
    await resetTree(capture);
    const visible = visiblePaths();
    // Two Downs walk the cursor to the second row; a selects all, leaving the
    // cursor and the anchor exactly where the walk put them.
    const grid = await pressSequence(
      keys,
      [KeyCodes.ARROW_DOWN, KeyCodes.ARROW_DOWN, "a"],
      capture,
    );
    const sel = useSelectionStore.getState();

    check(
      "a selects every visible row",
      sel.selectedPaths.size === visible.length &&
        visible.every((p) => sel.selectedPaths.has(p)),
      `[${sel.selectedPaths.size} of ${visible.length}]`,
    );
    check(
      "a leaves the cursor where it was",
      sel.cursorPath === visible[1],
      `cursor ${sel.cursorPath} want ${visible[1]}`,
    );
    check(
      "a leaves the anchor null (no range was started)",
      sel.anchorPath === null,
      `anchor ${sel.anchorPath}`,
    );
    // Every row paints on the selection surface: the raised band runs the whole
    // list, so no row keeps the flat panel surface.
    let allRaised = true;
    for (const p of visible) {
      const hit = findRow(grid, path.basename(p));
      if (hit === null || bgAt(grid, hit) !== SELECTED_BG) allRaised = false;
    }
    check("every visible row paints on the selection surface", allRaised);
  }

  // ── Keyboard: Escape clears the selection ──────────────────────────────────────
  // Escape drops the selection entirely, but leaves the cursor where it is: the
  // cursor is the row the keyboard is on, and clearing the selection does not move
  // the keyboard. The anchor is cleared too, because a range with no selected rows
  // has nothing to grow from.
  console.log(
    "\n=== state 16: Escape clears the selection ===",
  );
  {
    await resetTree(capture);
    const visible = visiblePaths();
    // Down anchors the cursor on the first row; a selects all; Escape clears. The
    // cursor never moves through any of it, so it is still on the first row.
    const grid = await pressSequence(
      keys,
      [KeyCodes.ARROW_DOWN, "a", KeyCodes.ESCAPE],
      capture,
    );
    const sel = useSelectionStore.getState();

    check(
      "Escape empties the selection",
      sel.selectedPaths.size === 0,
      `[${[...sel.selectedPaths].join(", ")}]`,
    );
    check(
      "Escape clears the anchor",
      sel.anchorPath === null,
      `anchor ${sel.anchorPath}`,
    );
    check(
      "Escape leaves the cursor where it was",
      sel.cursorPath === visible[0],
      `cursor ${sel.cursorPath} want ${visible[0]}`,
    );
    // No row keeps the selection surface once the selection is cleared.
    let noneRaised = true;
    for (const p of visible) {
      const hit = findRow(grid, path.basename(p));
      if (hit !== null && bgAt(grid, hit) !== SURFACE_BG) noneRaised = false;
    }
    check("no row paints on the selection surface after Escape", noneRaised);
  }

  // ── Keyboard: Enter activates the cursor row ───────────────────────────────────
  // Enter acts on the row the cursor is on, the way the return key in Finder and
  // VSCode does: a directory toggles open or closed, a file opens in the editor.
  // The cursor does not move — activating a row is not navigating away from it.
  console.log(
    "\n=== state 17: Enter activates the cursor row ===",
  );
  {
    await resetTree(capture);
    const visible = visiblePaths();
    // The first visible row is a directory (the store lists directories first), so
    // Enter on it toggles it open.
    const target = visible[0];
    const targetName = path.basename(target);
    // One Down walks the cursor off "above the list" and onto the first row; Enter
    // then activates that row, and the cursor stays put.
    const grid = await pressSequence(
      keys,
      [KeyCodes.ARROW_DOWN, KeyCodes.RETURN],
      capture,
    );

    // The directory is now open: its indicator flips from ▸ to ▾, and its children
    // appear in the tree.
    const targetHit = findRow(grid, targetName);
    check(
      "Enter on a directory opens it",
      targetHit !== null && indicatorCell(grid, targetHit).ch === "▾",
      targetHit
        ? `indicator is ${JSON.stringify(indicatorCell(grid, targetHit).ch)}`
        : "(absent)",
    );
    check(
      "Enter does not move the cursor",
      useSelectionStore.getState().cursorPath === target,
      `cursor ${useSelectionStore.getState().cursorPath} want ${target}`,
    );
  }

  // ── Keyboard: Home and End jump to the first and last row ─────────────────────
  // Home and End place the cursor on the first and last visible row, however far
  // they are from the row the cursor was on: the jump names the row directly, the
  // way the home and end keys in a text editor do, and leaves the selection alone.
  console.log(
    "\n=== state 18: Home and End jump to the first and last row ===",
  );
  {
    await resetTree(capture);
    const visible = visiblePaths();

    // End jumps to the last visible row.
    let grid = await pressSequence(keys, [KeyCodes.END], capture);
    let sel = useSelectionStore.getState();
    check(
      "End puts the cursor on the last visible row",
      sel.cursorPath === visible[visible.length - 1],
      `cursor ${sel.cursorPath} want ${visible[visible.length - 1]}`,
    );
    check(
      "End leaves the selection empty",
      sel.selectedPaths.size === 0,
      `[${[...sel.selectedPaths].join(", ")}]`,
    );

    // Home jumps back to the first visible row.
    grid = await pressSequence(keys, [KeyCodes.HOME], capture);
    sel = useSelectionStore.getState();
    check(
      "Home puts the cursor on the first visible row",
      sel.cursorPath === visible[0],
      `cursor ${sel.cursorPath} want ${visible[0]}`,
    );
    check(
      "Home leaves the selection empty",
      sel.selectedPaths.size === 0,
      `[${[...sel.selectedPaths].join(", ")}]`,
    );
  }

  console.log(
    "\n=== state 19: right-click on an unselected row selects it and opens the menu ===",
  );
  {
    await resetTree(capture);
    // The target directory is unselected: resetTree emptied the selection. A
    // right-click on its name area selects it and opens the menu over it.
    const pos = await rightClickRow(capture, renderer, mouse, dirDisplay, true);

    // The right-click selected the row: the selection holds that one row, and the
    // cursor moved to it, the same two things a plain click does.
    const sel = useSelectionStore.getState();
    check(
      "right-click selects the row",
      sel.selectedPaths.size === 1 && sel.selectedPaths.has(dirPath),
      `[${[...sel.selectedPaths].join(", ")}]`,
    );
    check(
      "right-click moves the cursor to the row",
      sel.cursorPath === dirPath,
      `cursor ${sel.cursorPath}`,
    );

    // The menu opened over that one row, anchored exactly where the pointer was,
    // with the first option highlighted.
    const menu = useContextMenuStore.getState();
    check("the menu opened", menu.open === true, `open=${menu.open}`);
    check(
      "the menu's target is the row alone",
      menu.targetPaths.length === 1 && menu.targetPaths[0] === dirPath,
      `[${menu.targetPaths.join(", ")}]`,
    );
    check(
      "the menu is anchored at the pointer",
      menu.anchor !== null &&
        menu.anchor.x === pos.x &&
        menu.anchor.y === pos.y,
      `anchor ${JSON.stringify(menu.anchor)} want {x:${pos.x},y:${pos.y}}`,
    );
    check(
      "the menu highlights the first option",
      menu.highlightedIndex === 0,
      `highlightedIndex=${menu.highlightedIndex}`,
    );

    // The menu renders the four options, and the highlighted one — the first —
    // sits on the raised hover surface with a bright label, while the rest sit on
    // the menu's own surface with a dim label.
    const grid = await captureGrid(capture);
    const opt0 = readMenuOption(grid, 0);
    const opt1 = readMenuOption(grid, 1);
    const opt2 = readMenuOption(grid, 2);
    const opt3 = readMenuOption(grid, 3);
    check(
      "the menu lists the four options",
      opt0.label === "Open" &&
        opt1.label === "Rename" &&
        opt2.label === "Delete" &&
        opt3.label === "Move",
      `[${opt0.label}, ${opt1.label}, ${opt2.label}, ${opt3.label}]`,
    );
    check(
      "the highlighted option is on the raised hover surface",
      opt0.bg === SELECTED_BG,
      `${opt0.bg} want ${SELECTED_BG}`,
    );
    check(
      "the highlighted option has a bright label",
      opt0.fg === TEXT,
      `${opt0.fg} want ${TEXT}`,
    );
    check(
      "the unhighlighted options are on the menu's surface",
      opt1.bg === MENU_SURFACE &&
        opt2.bg === MENU_SURFACE &&
        opt3.bg === MENU_SURFACE,
      `[${opt1.bg}, ${opt2.bg}, ${opt3.bg}]`,
    );
    check(
      "the unhighlighted options have a dim label",
      opt1.fg === MENU_DIM && opt2.fg === MENU_DIM && opt3.fg === MENU_DIM,
      `[${opt1.fg}, ${opt2.fg}, ${opt3.fg}]`,
    );
  }

  console.log(
    "\n=== state 20: the arrows move the menu's highlight, wrapping at both ends ===",
  );
  {
    await resetTree(capture);
    // Open the menu over the target directory, so the arrows have a menu to walk.
    await rightClickRow(capture, renderer, mouse, dirDisplay, true);

    // The down arrow moves the highlight down one option: from the first (Open) to
    // the second (Rename).
    let grid = await pressSequence(keys, [KeyCodes.ARROW_DOWN], capture);
    let menu = useContextMenuStore.getState();
    check(
      "down moves the highlight to the second option",
      menu.highlightedIndex === 1,
      `highlightedIndex=${menu.highlightedIndex}`,
    );
    check(
      "the second option is now highlighted",
      readMenuOption(grid, 1).bg === SELECTED_BG &&
        readMenuOption(grid, 1).fg === TEXT &&
        readMenuOption(grid, 0).bg === MENU_SURFACE &&
        readMenuOption(grid, 0).fg === MENU_DIM,
      `opt1=${JSON.stringify(readMenuOption(grid, 1))} opt0=${JSON.stringify(readMenuOption(grid, 0))}`,
    );

    // The up arrow moves it back up one option: from the second (Rename) to the
    // first (Open).
    grid = await pressSequence(keys, [KeyCodes.ARROW_UP], capture);
    menu = useContextMenuStore.getState();
    check(
      "up moves the highlight back to the first option",
      menu.highlightedIndex === 0,
      `highlightedIndex=${menu.highlightedIndex}`,
    );

    // Walking down past the last option wraps to the first, and walking up past the
    // first wraps to the last: the highlight never leaves the list.
    grid = await pressSequence(keys, [KeyCodes.ARROW_DOWN, KeyCodes.ARROW_DOWN, KeyCodes.ARROW_DOWN, KeyCodes.ARROW_DOWN], capture);
    menu = useContextMenuStore.getState();
    check(
      "down past the last option wraps to the first",
      menu.highlightedIndex === 0,
      `highlightedIndex=${menu.highlightedIndex}`,
    );

    grid = await pressSequence(keys, [KeyCodes.ARROW_UP], capture);
    menu = useContextMenuStore.getState();
    check(
      "up past the first option wraps to the last",
      menu.highlightedIndex === CONTEXT_MENU_ITEMS.length - 1,
      `highlightedIndex=${menu.highlightedIndex} want ${CONTEXT_MENU_ITEMS.length - 1}`,
    );

    // The wrapped highlight still paints the four options, with the highlighted one
    // on the raised hover surface and the rest on the menu's surface.
    const optLast = readMenuOption(grid, CONTEXT_MENU_ITEMS.length - 1);
    check(
      "the wrapped highlight is on the raised hover surface",
      optLast.bg === SELECTED_BG && optLast.fg === TEXT,
      `last=${JSON.stringify(optLast)}`,
    );
  }

  console.log(
    "\n=== state 21: Enter activates the highlighted option and closes the menu, running no action ===",
  );
  {
    await resetTree(capture);
    // Open the menu over the target directory, with the first option (Open)
    // highlighted.
    await rightClickRow(capture, renderer, mouse, dirDisplay, true);
    let menu = useContextMenuStore.getState();
    check(
      "the menu is open before activating",
      menu.open === true,
      `open=${menu.open}`,
    );

    // Enter activates the highlighted option. The menu is UI-only for now, so
    // activating closes it and runs no action: the row stays selected, and no
    // directory toggles or file opens.
    await pressSequence(keys, [KeyCodes.RETURN], capture);
    menu = useContextMenuStore.getState();
    check(
      "Enter closes the menu",
      menu.open === false,
      `open=${menu.open}`,
    );
    check(
      "closing the menu drops its target, anchor, and highlight",
      menu.targetPaths.length === 0 &&
        menu.anchor === null &&
        menu.highlightedIndex === 0,
      `targets=${JSON.stringify(menu.targetPaths)} anchor=${JSON.stringify(menu.anchor)} highlightedIndex=${menu.highlightedIndex}`,
    );

    // No action ran: the selection is exactly what the right-click left it — the
    // target directory alone, still selected — and the tree is unchanged.
    const sel = useSelectionStore.getState();
    check(
      "activating runs no selection action",
      sel.selectedPaths.size === 1 && sel.selectedPaths.has(dirPath),
      `[${[...sel.selectedPaths].join(", ")}]`,
    );
    check(
      "activating runs no tree action",
      useTreeStore.getState().openPaths.has(dirPath) === false,
      `openPaths=${JSON.stringify([...useTreeStore.getState().openPaths])}`,
    );
  }

  console.log(
    "\n=== state 22: a click on an option activates it and closes the menu ===",
  );
  {
    await resetTree(capture);
    // Open the menu over the target directory, with the first option (Open)
    // highlighted.
    await rightClickRow(capture, renderer, mouse, dirDisplay, true);

    // Move the pointer onto the second option (Rename). A move over the option
    // box fires its onMouseOver, which puts the highlight on it.
    const pos = optionPos(1);
    await mouse.moveTo(pos.x, pos.y);
    await sleep(KEY_SETTLE_MS);
    let menu = useContextMenuStore.getState();
    check(
      "moving over an option highlights it",
      menu.highlightedIndex === 1,
      `highlightedIndex=${menu.highlightedIndex}`,
    );

    // A click on the option activates it. The option box owns the mouseUp event
    // (the menu sits above the backdrop), so the click's mouseUp runs the
    // option's activate action, which closes the menu.
    await mouse.click(pos.x, pos.y, MouseButtons.LEFT);
    await sleep(KEY_SETTLE_MS);
    menu = useContextMenuStore.getState();
    check(
      "a click on an option closes the menu",
      menu.open === false,
      `open=${menu.open}`,
    );
    check(
      "closing the menu drops its target, anchor, and highlight",
      menu.targetPaths.length === 0 &&
        menu.anchor === null &&
        menu.highlightedIndex === 0,
      `targets=${JSON.stringify(menu.targetPaths)} anchor=${JSON.stringify(menu.anchor)} highlightedIndex=${menu.highlightedIndex}`,
    );

    // No action ran: the selection is exactly what the right-click left it — the
    // target directory alone, still selected — and the tree is unchanged.
    const sel = useSelectionStore.getState();
    check(
      "activating runs no selection action",
      sel.selectedPaths.size === 1 && sel.selectedPaths.has(dirPath),
      `[${[...sel.selectedPaths].join(", ")}]`,
    );
    check(
      "activating runs no tree action",
      useTreeStore.getState().openPaths.has(dirPath) === false,
      `openPaths=${JSON.stringify([...useTreeStore.getState().openPaths])}`,
    );
  }

  console.log(
    "\n=== state 23: Escape closes the menu, running no action ===",
  );
  {
    await resetTree(capture);
    // Open the menu over the target directory, which the right-click selects.
    await rightClickRow(capture, renderer, mouse, dirDisplay, true);
    let menu = useContextMenuStore.getState();
    check(
      "the menu is open before Escape",
      menu.open === true,
      `open=${menu.open}`,
    );

    // Escape closes the menu. The menu is modal, so the key reaches it before
    // the focus gate: while it is open, Escape is the menu's own close, and the
    // tree beneath never sees the key — the selection is left exactly as the
    // right-click made it.
    await pressSequence(keys, [KeyCodes.ESCAPE], capture);
    menu = useContextMenuStore.getState();
    check(
      "Escape closes the menu",
      menu.open === false,
      `open=${menu.open}`,
    );
    check(
      "closing the menu drops its target, anchor, and highlight",
      menu.targetPaths.length === 0 &&
        menu.anchor === null &&
        menu.highlightedIndex === 0,
      `targets=${JSON.stringify(menu.targetPaths)} anchor=${JSON.stringify(menu.anchor)} highlightedIndex=${menu.highlightedIndex}`,
    );

    // The selection is what the right-click left it: the target directory alone.
    // Escape closed the menu, it did not clear the selection.
    const sel = useSelectionStore.getState();
    check(
      "Escape closes the menu without touching the selection",
      sel.selectedPaths.size === 1 && sel.selectedPaths.has(dirPath),
      `[${[...sel.selectedPaths].join(", ")}]`,
    );
  }

  console.log(
    "\n=== state 24: a click on the backdrop closes the menu ===",
  );
  {
    await resetTree(capture);
    // Open the menu over the target directory, so there is a menu to dismiss.
    await rightClickRow(capture, renderer, mouse, dirDisplay, true);
    let menu = useContextMenuStore.getState();
    check(
      "the menu is open before the click",
      menu.open === true,
      `open=${menu.open}`,
    );

    // A click anywhere outside the menu box hits the backdrop, which closes the
    // menu. The backdrop sits beneath the menu, so the click must land outside
    // the menu's own box: the editor panel's area, far right of the tree and of
    // the menu, is the backdrop.
    await mouse.click(TERM_WIDTH - 2, 0, MouseButtons.LEFT);
    await sleep(KEY_SETTLE_MS);
    menu = useContextMenuStore.getState();
    check(
      "a click on the backdrop closes the menu",
      menu.open === false,
      `open=${menu.open}`,
    );
    check(
      "closing the menu drops its target, anchor, and highlight",
      menu.targetPaths.length === 0 &&
        menu.anchor === null &&
        menu.highlightedIndex === 0,
      `targets=${JSON.stringify(menu.targetPaths)} anchor=${JSON.stringify(menu.anchor)} highlightedIndex=${menu.highlightedIndex}`,
    );
  }

  console.log(
    "\n=== state 25: a right-click within a multi-selection acts on the whole selection ===",
  );
  {
    await resetTree(capture);
    const visible = visiblePaths();

    // Build a multi-selection: one Down walks the cursor onto the first row, and
    // "a" selects every visible row, leaving the cursor on the first row and the
    // anchor null (a select-all starts no range).
    await pressSequence(keys, [KeyCodes.ARROW_DOWN, "a"], capture);
    let sel = useSelectionStore.getState();
    check(
      "the multi-selection holds every visible row",
      sel.selectedPaths.size === visible.length &&
        visible.every((p) => sel.selectedPaths.has(p)),
      `[${sel.selectedPaths.size} of ${visible.length}]`,
    );
    check(
      "the cursor is on the first row, and the second row is a different row",
      sel.cursorPath === visible[0] && visible[1] !== visible[0],
      `cursor ${sel.cursorPath}`,
    );

    // Right-click the second row, which is part of the selection but is not the
    // cursor's row: the cursor is on the first row, the pointer is on the second.
    // A right-click on a row that is already selected leaves the selection alone —
    // it does not collapse the selection to the row under the pointer — and the
    // menu opens over the whole selection, the same rows the selection highlights,
    // and never on the cursor's row alone.
    const second = visible[1];
    await rightClickRow(capture, renderer, mouse, path.basename(second), true);

    sel = useSelectionStore.getState();
    check(
      "the right-click leaves the selection alone",
      sel.selectedPaths.size === visible.length &&
        visible.every((p) => sel.selectedPaths.has(p)),
      `[${sel.selectedPaths.size} of ${visible.length}]`,
    );
    check(
      "the right-click does not move the cursor",
      sel.cursorPath === visible[0],
      `cursor ${sel.cursorPath} want ${visible[0]}`,
    );
    check(
      "the right-click does not move the anchor",
      sel.anchorPath === null,
      `anchor ${sel.anchorPath}`,
    );

    const menu = useContextMenuStore.getState();
    check("the menu opened", menu.open === true, `open=${menu.open}`);
    check(
      "the menu's target is the whole selection, and nothing more",
      menu.targetPaths.length === visible.length &&
        visible.every((p) => menu.targetPaths.includes(p)),
      `targets=[${menu.targetPaths.join(", ")}]`,
    );

    // The target is the whole selection, not the row under the cursor: it holds
    // more than the cursor's row alone, and it includes the row under the pointer
    // and every other selected row, the same set the selection highlights.
    check(
      "the menu does not act on the cursor's row alone",
      menu.targetPaths.length > 1 && menu.targetPaths.includes(second),
      `targets=[${menu.targetPaths.join(", ")}]`,
    );

    closeMenu();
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