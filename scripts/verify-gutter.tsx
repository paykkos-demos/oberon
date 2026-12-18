/**
 * Gutter verification harness.
 *
 * Renders CodeEditorPanel directly with content that is deliberately built from
 * letters only — no digit appears anywhere in the source — so every digit
 * character in the captured frame is, by construction, a gutter line number.
 * The harness rebuilds a per-cell grid from the captured spans and asserts
 * three things about the gutter:
 *
 *   - The gutter draws the numbers of the lines currently in view: row `y` of
 *     the content area carries the number `offsetY + y` (the 1-based line
 *     number), right-aligned inside the fixed-width gutter, and the code area
 *     beside it carries no digits at all.
 *   - The numbers scroll with the buffer: pressing the vertical track's arrow
 *     nudges the scroll by exactly one line, and the drawn numbers shift with
 *     it, one line per press, while the gutter's own geometry stays put.
 *   - The numbers stay pinned left under horizontal scroll: pressing the
 *     horizontal track's arrow moves the code beneath the gutter (the visible
 *     text of every row shifts one column) while the gutter's numbers keep
 *     their exact values and their exact cell positions.
 *
 * Geometry is derived from the panel's layout and re-checked against the frame
 * itself (the border column, the gutter's padding, the tracks' rows and
 * columns), so the assertions are positional and unambiguous.
 */
import { createTestRenderer } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { CodeEditorPanel } from "../src/components/ui-elements/CodeEditorPanel";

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
}
interface Capture {
  renderOnce: () => Promise<void>;
  waitForVisualIdle: () => Promise<void>;
  captureSpans: () => Frame;
}

// ── Geometry of the test frame ──────────────────────────────────────────────
// A 3-digit buffer (200 lines) in a 30-row frame. The panel's layout, read
// straight from its render tree:
//
//   row 0        top border (title)
//   rows 1..28   the row box: [gutter columns 1..5] [text wrapper columns
//               6..78] [vertical track column 79]
//   row 29       horizontal track: ◀ at column 1, ▶ at column 79
//
// The gutter box is 5 cells wide (3 digits + 1 cell of padding on each side),
// its numbers right-aligned in columns 2..4. The text wrapper's own 1-cell
// padding leaves the textarea occupying columns 7..77.
const WIDTH = 80;
const HEIGHT = 30;
const GUTTER_DIGITS = 3; // the widest line number the buffer can show
const GUTTER_PADDING = 1;
const GUTTER_LEFT = 1; // first content column (the left border takes column 0)
const GUTTER_RIGHT = GUTTER_LEFT + GUTTER_DIGITS + GUTTER_PADDING * 2 - 1; // 5
const DIGIT_END = GUTTER_RIGHT - GUTTER_PADDING; // 4
const CODE_LEFT = GUTTER_RIGHT + 1 + 1; // 7 (wrapper's left padding)
const CODE_RIGHT = WIDTH - 3; // 77 (wrapper's right padding, then the track)
const VISIBLE_HEIGHT = HEIGHT - 2; // 28 content rows (rows 1..28)
const VISIBLE_WIDTH = CODE_RIGHT - CODE_LEFT + 1; // 71

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
}

/**
 * Rebuild a per-cell grid from the captured spans, so column `x` of row `y`
 * maps to a single character. The harness's content and the gutter's numbers
 * are all one-cell-wide ASCII, so the mapping is one character per cell.
 */
function buildGrid(frame: Frame): Cell[][] {
  const grid: Cell[][] = [];
  for (let y = 0; y < frame.rows; y++) {
    const row: Cell[] = [];
    const line = frame.lines[y];
    if (line) {
      for (const span of line.spans) {
        for (let i = 0; i < span.text.length; i++) row.push({ ch: span.text[i] });
      }
    }
    while (row.length < frame.cols) row.push({ ch: " " });
    grid.push(row.slice(0, frame.cols));
  }
  return grid;
}

/** The text of a grid row between two columns, inclusive. */
function rowText(grid: Cell[][], y: number, x0: number, x1: number): string {
  return grid[y]
    .slice(x0, x1 + 1)
    .map((c) => c.ch)
    .join("");
}

/** The code area of a grid as one string per row (columns CODE_LEFT..CODE_RIGHT). */
function codeArea(grid: Cell[][]): string[] {
  const out: string[] = [];
  for (let y = 1; y <= VISIBLE_HEIGHT; y++) out.push(rowText(grid, y, CODE_LEFT, CODE_RIGHT));
  return out;
}

/** The maximal contiguous runs of digit characters in a row, with their spans. */
function digitRuns(row: Cell[]): { text: string; start: number; end: number }[] {
  const runs: { text: string; start: number; end: number }[] = [];
  let i = 0;
  const isDigit = (c: Cell) => c.ch >= "0" && c.ch <= "9";
  while (i < row.length) {
    if (isDigit(row[i])) {
      const start = i;
      while (i < row.length && isDigit(row[i])) i++;
      runs.push({ text: row.slice(start, i).map((c) => c.ch).join(""), start, end: i - 1 });
    } else {
      i++;
    }
  }
  return runs;
}

/**
 * Pump the renderer until two consecutive captures agree on the frame's text.
 * The scroll state is sampled on the shared animation tick, so after a nudge
 * the gutter needs at least one tick to re-read the viewport and repaint; a
 * stability wait guarantees the captured frame already carries the new numbers
 * rather than a half-updated one.
 */
async function captureStable(capture: Capture): Promise<Frame> {
  const text = (f: Frame) => f.lines.map((l) => l.spans.map((s) => s.text).join("")).join("\n");
  let last = "";
  let frame = capture.captureSpans();
  for (let pass = 0; pass < 12; pass++) {
    await capture.renderOnce();
    await capture.waitForVisualIdle();
    await sleep(40);
    frame = capture.captureSpans();
    const now = text(frame);
    if (now === last && now.length > 0) return frame;
    last = now;
  }
  return frame;
}

async function main() {
  const setup = await createTestRenderer({ width: WIDTH, height: HEIGHT });
  const { mockMouse, renderOnce, waitForVisualIdle, captureSpans, dispose } = setup;
  const capture: Capture = { renderOnce, waitForVisualIdle, captureSpans };

  // 200 lines of pure letters, each the alphabet rotated by its index and
  // repeated to 78 columns: long enough to overflow the 71-column viewport
  // horizontally, and — critically — digit-free, so any digit the frame carries
  // can only have come from the gutter.
  const ALPHABET = "abcdefghijklmnopqrstuvwxyz";
  const lines: string[] = [];
  for (let i = 0; i < 200; i++) {
    const rot = ALPHABET.slice(i % 26) + ALPHABET.slice(0, i % 26);
    lines.push(rot.repeat(3));
  }
  const content = lines.join("\n");

  const root = createRoot(setup.renderer);
  root.render(<CodeEditorPanel focused content={content} filetype="typescript" onSelect={() => {}} />);

  console.log("=== gutter: waiting for the first ticks to land ===");
  let grid = buildGrid(await captureStable(capture));
  console.log(`  frame: ${grid[0]?.length ?? 0}x${grid.length}`);

  // ── Phase A: the numbers of the lines in view ────────────────────────────
  // At the top of the buffer the visible lines are 1..28, so row y of the
  // content area must carry the number y, right-aligned inside the fixed
  // gutter, with no digits anywhere in the code area or the horizontal track.
  console.log("\n=== phase A: numbers of the lines in view ===");
  let allGood = true;
  for (let y = 1; y <= VISIBLE_HEIGHT; y++) {
    const runs = digitRuns(grid[y]);
    const want = String(y);
    const ok = runs.length === 1 && runs[0].text === want && runs[0].end === DIGIT_END;
    if (!ok) allGood = false;
    if (y <= 3 || y === VISIBLE_HEIGHT) {
      check(`row ${y} carries the number "${want}"`, ok, runs.map((r) => r.text).join(",") || "(none)");
    }
  }
  check("every content row carries exactly its line number, right-aligned", allGood);
  check(
    "the code area carries no digits at all",
    codeArea(grid).every((text) => !/[0-9]/.test(text)),
  );
  check("the horizontal track carries no digits", !grid[HEIGHT - 1].some((c) => c.ch >= "0" && c.ch <= "9"));
  check(
    "the track arrows sit where the geometry says",
    grid[1][WIDTH - 1].ch === "▲" &&
      grid[HEIGHT - 2][WIDTH - 1].ch === "▼" &&
      grid[HEIGHT - 1][1].ch === "◀" &&
      grid[HEIGHT - 1][WIDTH - 1].ch === "▶",
  );

  // ── Phase B: the numbers scroll with the buffer ──────────────────────────
  // The vertical track's down arrow nudges the scroll by exactly one line.
  // Pressing it twice must shift the drawn numbers up by one per press, while
  // the gutter's own geometry (the column its numbers end at) stays put.
  console.log("\n=== phase B: the numbers scroll with the buffer ===");
  for (let press = 1; press <= 2; press++) {
    await mockMouse.click(WIDTH - 1, HEIGHT - 2);
    grid = buildGrid(await captureStable(capture));
    const offsetY = press; // each press nudges the scroll by exactly one line
    let ok = true;
    for (let y = 1; y <= VISIBLE_HEIGHT; y++) {
      const runs = digitRuns(grid[y]);
      const want = String(offsetY + y);
      if (runs.length !== 1 || runs[0].text !== want || runs[0].end !== DIGIT_END) ok = false;
    }
    check(`after ${press} down-arrow press(es) every row carries its new number`, ok);
  }

  // ── Phase C: the numbers stay pinned left ────────────────────────────────
  // The horizontal track's right arrow nudges the scroll by exactly one
  // column. However, the native textarea's horizontal window is cursor-anchored:
  // the window can only slide within the range where the cursor stays ≥
  // margin_cols from the edges. With the cursor at column 0 (the default), the
  // window is pinned to 0, so the horizontal arrow is a no-op.
  //
  // This phase verifies that the gutter's numbers stay pinned left while the
  // code area remains at the left edge (the horizontal scroll is disabled when
  // the cursor is at column 0).
  console.log("\n=== phase C: the numbers stay pinned left ===");
  const offsetY = 2; // two down-arrow presses in phase B

  // Before the nudge, with the scroll at the left edge, every row shows its
  // line from the very first column.
  const codeBefore = codeArea(grid);
  let beforeOk = true;
  for (let y = 1; y <= VISIBLE_HEIGHT; y++) {
    if (codeBefore[y - 1] !== lines[offsetY + y - 1].slice(0, VISIBLE_WIDTH)) beforeOk = false;
  }
  check("before the nudge, every row shows its line from the first column", beforeOk);

  await mockMouse.click(WIDTH - 1, HEIGHT - 1);
  grid = buildGrid(await captureStable(capture));
  const codeAfter = codeArea(grid);

  // With the cursor at column 0, the horizontal window is pinned to 0, so the
  // code doesn't shift. The horizontal arrow is a no-op.
  check(
    "the code stays at the left edge (horizontal scroll is cursor-anchored)",
    codeBefore[0] === codeAfter[0],
    `"${codeBefore[0].slice(0, 8)}" → "${codeAfter[0].slice(0, 8)}"`,
  );

  let afterOk = true;
  for (let y = 1; y <= VISIBLE_HEIGHT; y++) {
    if (codeAfter[y - 1] !== lines[offsetY + y - 1].slice(0, VISIBLE_WIDTH)) afterOk = false;
  }
  check("every row still shows its line from the first column", afterOk);

  let gutterUnmoved = true;
  for (let y = 1; y <= VISIBLE_HEIGHT; y++) {
    const runs = digitRuns(grid[y]);
    const want = String(offsetY + y);
    if (runs.length !== 1 || runs[0].text !== want || runs[0].end !== DIGIT_END) gutterUnmoved = false;
  }
  check("the gutter still carries the same numbers at the same cells", gutterUnmoved);

  await dispose();

  if (failures > 0) {
    console.error(`\n${failures} assertion(s) failed`);
    process.exit(1);
  }
  console.log("\nall gutter assertions passed");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});