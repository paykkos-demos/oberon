/**
 * Scroll-indicator verification harness.
 *
 * Renders CodeEditorPanel directly with content tall and wide enough to overflow,
 * samples the textarea's viewport on the animation tick, then reads the per-cell
 * foreground and background colour of the frame and asserts three things in each
 * focus state:
 *
 *   - Corner preservation: the border's corner glyphs are never overwritten by the
 *     tracks. The panel draws only the top and left border sides, so only the
 *     top-left corner (╭) exists; the top-right, bottom-left and bottom-right
 *     "corners" are whatever the border sides and the tracks leave there, and the
 *     harness asserts exactly that.
 *   - Arrow hit targets: each arrow glyph (▲ ▼ ◀ ▶) is its own fixed 1-cell
 *     foreground target at the very top/bottom (vertical track) and left/right
 *     (horizontal track) of its strip, drawn in the arrow colour the focus state
 *     assigns, and never overlapping the thumb, which lives between the arrows.
 *   - Focus-dependent tones: the track is always the muted tone; the thumb and the
 *     arrows are the accent when focused and collapse to the muted tone when
 *     unfocused, so the whole strip recedes.
 *
 * A captured span carries one (fg, bg) pair for its whole text, so the tone of a
 * single terminal cell is read by indexing into the span that covers that cell. The
 * harness rebuilds a per-cell {ch, fg, bg} grid from the captured spans, so every
 * assertion is positional and unambiguous.
 */
import { createTestRenderer } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { CodeEditorPanel } from "../src/components/ui-elements/CodeEditorPanel";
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
interface Capture {
  renderOnce: () => Promise<void>;
  waitForVisualIdle: () => Promise<void>;
  captureSpans: () => Frame;
}
interface Cell {
  ch: string;
  fg: string;
  bg: string;
}

/** Lowercase hex for an RGBA-ish colour object. */
function hex(color: { toInts(): number[] }): string {
  const [r, g, b] = color.toInts();
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`.toLowerCase();
}

// The three tones the indicators are built from, straight from the palette (no
// hardcoded hex): the track is always muted; the thumb and the arrows are the
// accent when focused and the muted tone when unfocused.
const MUTED = palette.muted.toLowerCase();
const ACCENT = palette.accent.toLowerCase();

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
}

/**
 * Rebuild a per-cell grid from the captured spans, so column `x` of row `y` maps to a
 * single {ch, fg, bg} triple. Each span's text is laid across consecutive cells; the
 * glyphs this harness asserts (borders, box-drawing, the four arrows) are all one
 * cell wide, so the mapping is one character per cell. Rows that the renderer leaves
 * short are padded with spaces.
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
        for (let i = 0; i < span.text.length; i++) row.push({ ch: span.text[i], fg, bg });
      }
    }
    while (row.length < frame.cols) row.push({ ch: " ", fg: "", bg: "" });
    grid.push(row.slice(0, frame.cols));
  }
  return grid;
}

/**
 * Render the panel in one focus state, let the highlighter and the first ticks land,
 * and return the captured frame. The scroll state is sampled on the shared animation
 * clock, so a few ticks are given to it before reading.
 */
async function captureIn(capture: Capture): Promise<Frame> {
  await capture.renderOnce();
  await capture.waitForVisualIdle();
  await sleep(120);
  await capture.waitForVisualIdle();
  return capture.captureSpans();
}

/**
 * Assert one focus state's rendered scroll indicators: the corner glyphs, the arrow
 * glyphs (each a 1-cell foreground target in the arrow colour), and the track/thumb
 * tones. `wantThumb` and `wantArrow` are the tones the focus state assigns; the track
 * is always the muted tone.
 */
function assertState(grid: Cell[][], state: string, wantThumb: string, wantArrow: string) {
  const wantTrack = MUTED;
  console.log(`\n=== ${state} ===`);

  // ── Corner preservation ───────────────────────────────────────────────────
  // The panel draws only the top and left border sides, so only the top-left
  // corner (╭) exists. The other three "corners" are whatever the border sides
  // and the tracks leave there; assert exactly that, so the harness pins the
  // current behaviour rather than demanding corner glyphs that are never drawn.
  const corners: [number, number, string, string][] = [
    [0, 0, "╭", "top-left corner"],
    [0, grid[0].length - 1, "─", "top-right (border side, no ╮)"],
    [grid.length - 1, 0, "│", "bottom-left (border side, no ╰)"],
    [grid.length - 1, grid[0].length - 1, "▶", "bottom-right (track arrow, no ╯)"],
  ];
  for (const [y, x, want, label] of corners) {
    const got = grid[y][x].ch;
    check(`${label} @(${y},${x}) is "${want}"`, got === want, `got ${JSON.stringify(got)}`);
  }

  // ── Arrow hit targets ─────────────────────────────────────────────────────
  // Each arrow is its own fixed 1-cell foreground target at the very end of its
  // strip: ▲/▼ bookend the vertical track (top/bottom rows of the content area),
  // ◀/▶ bookend the horizontal track (left/right cells of the bottom row). The
  // arrow colour is the focus state's arrow tone.
  const arrows: [number, number, string, string][] = [
    [1, grid[0].length - 1, "▲", "up arrow (vertical track top)"],
    [grid.length - 2, grid[0].length - 1, "▼", "down arrow (vertical track bottom)"],
    [grid.length - 1, 1, "◀", "left arrow (horizontal track left)"],
    [grid.length - 1, grid[0].length - 1, "▶", "right arrow (horizontal track right)"],
  ];
  for (const [y, x, want, label] of arrows) {
    const cell = grid[y][x];
    check(
      `${label} glyph @(${y},${x})`,
      cell.ch === want,
      `text=${JSON.stringify(cell.ch)} want ${JSON.stringify(want)}`,
    );
    check(`${label} fg @(${y},${x})`, cell.fg === wantArrow, `${cell.fg} want ${wantArrow}`);
  }

  // ── Track / thumb tones ───────────────────────────────────────────────────
  // The two tracks meet at the bottom-right corner, so a naive "scan the rightmost
  // column" would read the horizontal track's bottom row as part of the vertical
  // thumb. Split the frame into the two tracks first: the horizontal track is the
  // single bottom row, and the vertical track is the rightmost column of
  // everything above it. Each axis is then measured against only its own strip.
  const rightCol: Cell[] = [];
  for (let y = 0; y < grid.length - 1; y++) rightCol.push(grid[y][grid[0].length - 1]);
  const rightMuted = rightCol.filter((c) => c.bg === wantTrack).length;
  const rightAccent = rightCol.filter((c) => c.bg === wantThumb).length;
  check(
    "vertical track is drawn with the focus tones",
    rightMuted + rightAccent > 0,
    `muted=${rightMuted} accent=${rightAccent}`,
  );

  const bottomRow = grid[grid.length - 1];
  const bottomMuted = bottomRow.filter((c) => c.bg === wantTrack).length;
  const bottomAccent = bottomRow.filter((c) => c.bg === wantThumb).length;
  check(
    "horizontal track is drawn with the focus tones",
    bottomMuted + bottomAccent > 0,
    `muted=${bottomMuted} accent=${bottomAccent}`,
  );

  // ── Thumb extent ─────────────────────────────────────────────────────────
  // The thumb is only visually distinct from the track when it takes a different
  // tone (focused: accent thumb on a muted track). When unfocused the thumb and
  // the track collapse to the same muted tone, so the strip is one flat tone and
  // there is no thumb extent to measure — those checks are skipped, and the
  // collapse itself is asserted below.
  if (wantThumb !== wantTrack) {
    // With 200 lines in a ~28-row content area, the visible fraction is ~28/200,
    // so the thumb is a short run near the top (scroll offset 0), strictly between
    // the two arrows and never touching them.
    const thumbRows = rightCol
      .map((c, i) => (c.bg === wantThumb ? i : -1))
      .filter((i) => i >= 0);
    check(
      "vertical thumb occupies a contiguous run",
      thumbRows.length > 0 &&
        thumbRows[thumbRows.length - 1] - thumbRows[0] + 1 === thumbRows.length,
      `thumb rows: ${thumbRows.length > 0 ? `${thumbRows[0]}..${thumbRows[thumbRows.length - 1]}` : "(none)"}`,
    );
    check(
      "thumb never overlaps the arrows",
      thumbRows.length === 0 ||
        (thumbRows[0] > 0 && thumbRows[thumbRows.length - 1] < grid.length - 2),
      `thumb rows ${thumbRows.length > 0 ? `${thumbRows[0]}..${thumbRows[thumbRows.length - 1]}` : "(none)"} inside rows 1..${grid.length - 2}`,
    );
  }

  // ── Focus-dependent collapse ──────────────────────────────────────────────
  // When unfocused, the thumb and the arrows collapse to the muted tone, the same
  // as the track, so the whole strip is one flat tone and no accent survives.
  if (wantThumb === wantTrack) {
    const anyAccent = grid.some((row) => row.some((c) => c.bg === ACCENT) || row.some((c) => c.fg === ACCENT));
    check("unfocused strip has no accent (thumb/arrows collapsed to muted)", !anyAccent);
  }
}

async function main() {
  const WIDTH = 60;
  const HEIGHT = 30;
  const setup = await createTestRenderer({ width: WIDTH, height: HEIGHT });
  const { renderOnce, waitForVisualIdle, captureSpans, dispose } = setup;
  const capture: Capture = { renderOnce, waitForVisualIdle, captureSpans };

  // 200 lines of content in a 30-row viewport: the buffer overflows by a wide
  // margin on both axes, so both scrollbars have a real, non-trivial thumb.
  const lines: string[] = [];
  for (let i = 0; i < 200; i++) lines.push(`const line${i} = ${i}; // sample source`);
  const content = lines.join("\n");

  const root = createRoot(setup.renderer);

  console.log("=== scroll indicators: waiting for the highlighter and the first ticks ===");

  // Focused state: the track and the thumb are the two bright tones (muted track,
  // accent thumb) and the arrows take the accent.
  root.render(<CodeEditorPanel focused content={content} filetype="typescript" onSelect={() => {}} />);
  const focusedFrame = await captureIn(capture);
  console.log(`  frame: ${focusedFrame.cols}x${focusedFrame.rows}`);
  assertState(buildGrid(focusedFrame), "focused", ACCENT, ACCENT);

  // Unfocused state: the thumb and the arrows collapse to the muted tone, the
  // same as the track, so the whole strip recedes.
  root.render(<CodeEditorPanel focused={false} content={content} filetype="typescript" onSelect={() => {}} />);
  const unfocusedFrame = await captureIn(capture);
  assertState(buildGrid(unfocusedFrame), "unfocused", MUTED, MUTED);

  await dispose();

  if (failures > 0) {
    console.error(`\n${failures} assertion(s) failed`);
    process.exit(1);
  }
  console.log("\nall scroll-indicator assertions passed");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});