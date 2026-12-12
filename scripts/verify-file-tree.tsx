/**
 * File-tree color & toggle verification harness.
 *
 * Renders CodeTreeView directly (bypassing the welcome screen), drives the
 * folder open/close state with synthetic clicks and double-clicks, and asserts
 * the rendered colors of the tree's rows in each state:
 *
 *   - folder and file names render in the SAME primary text color (palette.text)
 *   - the open/close indicator glyph (▸ closed / ▾ open) renders in palette.text
 *   - a single click on the indicator toggles the folder: the indicator flips
 *     and the folder's children appear / disappear
 *   - a double-click on a folder row toggles it too
 *   - a single click on the row's name area does NOT toggle: the single-click
 *     target is the indicator cell alone
 *
 * Two subtleties make this harness non-trivial, and both are handled here:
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
 * The tree is a static list (no dynamic filesystem reading); the panel owns the
 * open/close state and the view passes the full flat entries list down.
 */
import { createTestRenderer, createMockMouse } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { CodeTreeView } from "../src/components/views/CodeTreeView";
import { palette } from "../src/theme";

interface Span {
  text: string;
  width: number;
  fg: { toInts(): number[] };
  bg: { toInts(): number[] };
}
interface Frame {
  lines: { spans: Span[] }[];
}
interface Capture {
  renderOnce: () => Promise<void>;
  waitForVisualIdle: () => Promise<void>;
  captureSpans: () => Frame;
}

const TEXT = palette.text; // #c0caf5 — the color every name and indicator must use
const MUTED = palette.muted; // #565f89 — the "dim folder" color names must NOT use

function hex(color: { toInts(): number[] }): string {
  const [r, g, b] = color.toInts();
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

let failures = 0;
function expect(label: string, actual: string, wanted: string) {
  const ok = actual.toLowerCase() === wanted.toLowerCase();
  if (!ok) failures++;
  console.log(
    `  ${ok ? "PASS" : "FAIL"}  ${label}: ${actual}${ok ? "" : ` (want ${wanted})`}`,
  );
}
function assertTrue(label: string, ok: boolean) {
  if (!ok) failures++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
}

/**
 * The first span whose text contains `needle`, or null if no span contains it.
 */
function findSpan(frame: Frame, needle: string): Span | null {
  for (const line of frame.lines) {
    for (const span of line.spans) {
      if (span.text.includes(needle)) return span;
    }
  }
  return null;
}

/** The fg color of the first span whose text contains `needle`, or "(absent)". */
function fgOf(frame: Frame, needle: string): string {
  const span = findSpan(frame, needle);
  return span ? hex(span.fg) : "(absent)";
}

/** True if some span's text contains `needle` (i.e. the text is rendered). */
function hasText(frame: Frame, needle: string): boolean {
  return findSpan(frame, needle) !== null;
}

/**
 * The span covering terminal column `x` on row `y`, or null if the row is
 * missing. Positional reads are used for the indicator cell, where a text search
 * would be ambiguous (a blank indicator is a space, and spaces are everywhere).
 */
function spanAt(frame: Frame, y: number, x: number): Span | null {
  const line = frame.lines[y];
  if (!line) return null;
  let col = 0;
  for (const span of line.spans) {
    if (x >= col && x < col + span.width) return span;
    col += span.width;
  }
  return null;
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

async function main() {
  const setup = await createTestRenderer({ width: 80, height: 24 });
  const { renderer, renderOnce, waitForVisualIdle, captureSpans, dispose } =
    setup;
  const mouse = createMockMouse(renderer);
  const capture: Capture = { renderOnce, waitForVisualIdle, captureSpans };

  const root = createRoot(renderer);
  root.render(<CodeTreeView />);

  // ── State 1: initial, all folders collapsed, no selection ─────────────────
  console.log("=== state 1: initial (all folders collapsed) ===");
  {
    const frame = await stableCapture(capture);

    // Folder and file names render in the same primary text color — and NOT the
    // dim folder color. The .gitignore row is the reference for "the color files
    // render with".
    const folderFg = fgOf(frame, "src/");
    const fileFg = fgOf(frame, ".gitignore");
    expect("folder name 'src/' fg", folderFg, TEXT);
    expect("file name '.gitignore' fg", fileFg, TEXT);
    assertTrue(
      "folder and file names share one color",
      folderFg === fileFg && folderFg === TEXT,
    );
    assertTrue(
      "names are not the dim folder color",
      folderFg !== MUTED && fileFg !== MUTED,
    );

    // Hidden entries are listed alongside regular ones: the hidden ".git" folder
    // renders with a trailing slash, in the same primary text color as every
    // other name.
    expect("hidden folder name '.git/' fg", fgOf(frame, ".git/"), TEXT);
    assertTrue("hidden folder '.git/' is listed", hasText(frame, ".git/"));

    // The collapsed folder shows the ▸ indicator. The indicator glyph and the
    // file's blank indicator cell both render in the primary text color.
    expect("collapsed indicator '▸' fg", fgOf(frame, "▸"), TEXT);
    assertTrue("collapsed folder shows '▸'", hasText(frame, "▸"));
    assertTrue("collapsed folder does not show '▾'", !hasText(frame, "▾"));

    // A file row has no indicator glyph: its indicator cell is a blank (space),
    // read positionally so the ambiguity of "any space" does not apply. The
    // first file row is ".gitignore" (row 2), since the hidden ".git" folder
    // now occupies row 1.
    const fileIndicator = spanAt(frame, 2, 2);
    assertTrue(
      "file indicator cell is blank (space)",
      fileIndicator !== null && fileIndicator.text.trim() === "",
    );
    expect(
      "file indicator cell fg",
      fileIndicator ? hex(fileIndicator.fg) : "(absent)",
      TEXT,
    );
  }

  // ── Toggle: double-click the "src" row to open it ─────────────────────────
  // The "src/" name sits on row 6 (the 6th visible row, under the title row and
  // the two hidden entries ".git" and ".gitignore"); col 10 lands on its name.
  await mouse.doubleClick(10, 6);
  renderer.clearSelection();

  console.log("\n=== state 2: 'src' opened by double-click ===");
  {
    const frame = await stableCapture(capture);

    // The open folder shows the ▾ indicator, in the primary text color.
    expect("open indicator '▾' fg", fgOf(frame, "▾"), TEXT);
    assertTrue("open folder shows '▾'", hasText(frame, "▾"));

    // The folder's children are now listed.
    assertTrue("opened folder lists child 'App.tsx'", hasText(frame, "App.tsx"));
    assertTrue(
      "opened folder lists child folder 'components/'",
      hasText(frame, "components/"),
    );

    // Names still render in the primary text color (not the selection color).
    expect("folder name 'src/' fg (toggled)", fgOf(frame, "src/"), TEXT);
    expect("child name 'App.tsx' fg", fgOf(frame, "App.tsx"), TEXT);
  }

  // ── Toggle back: double-click the "src" row again to collapse it ──────────
  await mouse.doubleClick(10, 6);
  renderer.clearSelection();

  console.log("\n=== state 3: 'src' collapsed again ===");
  {
    const frame = await stableCapture(capture);

    // The collapsed folder shows the ▸ indicator again.
    expect("collapsed indicator '▸' fg (toggled back)", fgOf(frame, "▸"), TEXT);
    assertTrue("collapsed folder shows '▸' again", hasText(frame, "▸"));

    // The folder's children are hidden again.
    assertTrue(
      "collapsed folder hides child 'App.tsx'",
      !hasText(frame, "App.tsx"),
    );
    assertTrue(
      "collapsed folder hides child folder 'components/'",
      !hasText(frame, "components/"),
    );

    // Names still render in the primary text color.
    expect("folder name 'src/' fg (collapsed)", fgOf(frame, "src/"), TEXT);
  }

  // ── Single-click on the indicator: one click is a whole toggle ─────────────
  // The "src/" row's indicator cell sits at col 2 (panel border col 0, then
  // paddingX 1), on row 6. A click there toggles on its own — the indicator's
  // handler stops the event before it can reach the row's double-click timer,
  // so no pair of clicks is needed.
  await mouse.click(2, 6);
  renderer.clearSelection();

  console.log(
    "\n=== state 4: 'src' opened by a single click on its indicator ===",
  );
  {
    const frame = await stableCapture(capture);

    assertTrue(
      "single click on the indicator opens the folder",
      hasText(frame, "App.tsx"),
    );
    assertTrue(
      "opened folder lists child folder 'components/'",
      hasText(frame, "components/"),
    );
    expect("open indicator '▾' fg", fgOf(frame, "▾"), TEXT);
  }

  // ── Single-click on the indicator: a nested folder toggles too ─────────────
  // The "components/" row sits on row 8, its indicator cell at col 4 (depth-1
  // indent 2, on top of the panel's own border and padding). A single click on
  // the nested indicator opens that folder, listing its own children.
  await mouse.click(4, 8);
  renderer.clearSelection();

  console.log(
    "\n=== state 5: nested 'components' opened by a single click on its indicator ===",
  );
  {
    const frame = await stableCapture(capture);

    assertTrue(
      "single click on the nested indicator opens the folder",
      hasText(frame, "ui-elements/"),
    );
    assertTrue(
      "opened nested folder lists child folder 'views/'",
      hasText(frame, "views/"),
    );
  }

  // ── Single-click on the name area: no toggle ───────────────────────────────
  // The "components/" name starts at col 9 (depth-1 indent 2 + indicator 1 +
  // gap 1 + icon 2 + gap 1) and spans cols 9-19; col 12 lands on it. The folder
  // is open, so a single click on its name must NOT collapse it: the single-click
  // target is the indicator cell alone, and a name click only arms the row's
  // double-click timer.
  await mouse.click(12, 8);
  renderer.clearSelection();

  console.log(
    "\n=== state 6: single click on the name area does not toggle ===",
  );
  {
    const frame = await stableCapture(capture);

    assertTrue(
      "name click leaves the folder open",
      hasText(frame, "ui-elements/"),
    );
    assertTrue(
      "name click does not collapse the folder",
      hasText(frame, "views/"),
    );
  }

  // ── Single-click on the indicator: toggles back ────────────────────────────
  // Clicking the nested indicator again collapses the folder and hides its
  // children.
  await mouse.click(4, 8);
  renderer.clearSelection();

  console.log(
    "\n=== state 7: nested 'components' collapsed by a single click on its indicator ===",
  );
  {
    const frame = await stableCapture(capture);

    assertTrue(
      "single click on the indicator collapses the folder",
      !hasText(frame, "ui-elements/"),
    );
    assertTrue(
      "collapsed nested folder hides child folder 'views/'",
      !hasText(frame, "views/"),
    );
  }

  await dispose();

  if (failures > 0) {
    console.error(`\n${failures} assertion(s) failed`);
    process.exit(1);
  }
  console.log("\nall file-tree color & toggle assertions passed");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
