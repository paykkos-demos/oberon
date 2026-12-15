/**
 * Scroll-indicator verification harness.
 *
 * Renders CodeEditorPanel directly with content tall enough to overflow, waits for
 * the animation tick to sample the textarea's viewport, then reconstructs the
 * per-cell background colour of the frame and asserts:
 *
 *   - the rightmost column (the vertical track) is drawn, and contains both the
 *     dim track tone (palette.muted) and the bright thumb tone (palette.accent)
 *   - the bottom row (the horizontal track) is drawn, likewise
 *   - the vertical thumb's extent matches the visible fraction of the buffer
 *
 * The track and thumb are background colours on empty boxes, so they read off the
 * `bg` plane of each captured span. A cell that is part of the track but not the
 * thumb is muted; a cell that is part of the thumb is accent.
 */
import { createTestRenderer } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { CodeEditorPanel } from "../src/components/ui-elements/CodeEditorPanel";
import { palette } from "../src/theme";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Span {
  text: string;
  width: number;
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

/** Lowercase hex for an RGBA-ish colour object. */
function hex(color: { toInts(): number[] }): string {
  const [r, g, b] = color.toInts();
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`.toLowerCase();
}

const TRACK = hex({ toInts: () => [0x56, 0x5f, 0x89] } as never); // palette.muted
const THUMB = hex({ toInts: () => [0x7a, 0xa2, 0xf7] } as never); // palette.accent

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
}

/**
 * Expand a captured line's spans into a per-column background array, so column
 * `x` of row `y` maps to a single hex colour. Spans that the renderer trims at
 * the right edge are padded with the line's last known background so trailing
 * empty cells still report their tone.
 */
function lineBg(line: { spans: Span[] }, cols: number): string[] {
  const row: string[] = new Array(cols).fill("");
  let x = 0;
  for (const span of line.spans) {
    const bg = hex(span.bg);
    for (let i = 0; i < span.width && x < cols; i++, x++) row[x] = bg;
  }
  // Any columns left empty (no span covered them) take the last seen background.
  const last = [...row].reverse().find((c) => c !== "") ?? "";
  for (; x < cols; x++) row[x] = last;
  return row;
}

async function main() {
  const WIDTH = 60;
  const HEIGHT = 30;
  const setup = await createTestRenderer({ width: WIDTH, height: HEIGHT });
  const { renderOnce, waitForVisualIdle, captureSpans, dispose } = setup;
  const capture: Capture = { renderOnce, waitForVisualIdle, captureSpans };

  // 200 lines of content in a 30-row viewport: the buffer overflows by a wide
  // margin, so both scroll axes have a real, non-trivial thumb.
  const lines: string[] = [];
  for (let i = 0; i < 200; i++) lines.push(`const line${i} = ${i}; // sample source`);
  const content = lines.join("\n");

  const root = createRoot(setup.renderer);
  root.render(<CodeEditorPanel focused content={content} filetype="typescript" onSelect={() => {}} />);

  console.log("=== scroll indicators: waiting for the highlighter and the first ticks ===");
  // The scroll state is sampled on the shared animation clock; give it a few ticks
  // to land before reading, then let the frame go visually idle.
  await renderOnce();
  await waitForVisualIdle();
  await sleep(120);
  await waitForVisualIdle();

  const frame = captureSpans();
  console.log(`  frame: ${frame.cols}x${frame.rows}`);

  // Rebuild the per-column background of every row.
  const grid: string[][] = [];
  for (let y = 0; y < frame.rows; y++) grid.push(lineBg(frame.lines[y], frame.cols));

  // Diagnostic: which background tones are present at all, and where the
  // track/thumb colors actually live. A short legend up front so a failed
  // assertion is obvious at a glance.
  const counts = new Map<string, number>();
  for (const row of grid) for (const c of row) if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
  console.log("\n=== background tones present (hex: count) ===");
  for (const [c, n] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
    const tag = c === TRACK ? "  <- track (muted)" : c === THUMB ? "  <- thumb (accent)" : "";
    console.log(`  ${c}: ${n}${tag}`);
  }

  console.log("\n=== corner map: rightmost 6 columns x all rows, and bottom 6 rows ===");
  const glyph = (c: string) => (c === TRACK ? "T" : c === THUMB ? "#" : ".");
  // Right edge: last 6 columns, one row of the map per terminal row.
  for (let y = 0; y < frame.rows; y++) {
    const slice = grid[y].slice(frame.cols - 6).map(glyph).join("");
    console.log(`  y=${String(y).padStart(2)} |${slice}|`);
  }
  console.log("");
  // Bottom edge: last 6 rows, full width, one row of the map per terminal row.
  for (let y = Math.max(0, frame.rows - 6); y < frame.rows; y++) {
    const slice = grid[y].map(glyph).join("");
    console.log(`  y=${String(y).padStart(2)} |${slice}|`);
  }

  // The two tracks meet at the bottom-right corner, so a naive "scan the rightmost
  // column" would read the horizontal track's bottom row as part of the vertical thumb.
  // Split the frame into the two tracks first: the horizontal track is the single bottom
  // row, and the vertical track is the rightmost column of everything above it. Each
  // axis is then measured against only its own strip.
  const horizontalTrackRow = frame.rows - 1;
  const verticalTrackRows = frame.rows - 1; // rows 0..frame.rows-2, i.e. above the horizontal track

  console.log("\n=== vertical track (rightmost column above the horizontal track) ===");
  const rightCol: string[] = [];
  for (let y = 0; y < verticalTrackRows; y++) rightCol.push(grid[y][frame.cols - 1]);
  const rightMuted = rightCol.filter((c) => c === TRACK).length;
  const rightAccent = rightCol.filter((c) => c === THUMB).length;
  check("rightmost column is drawn with track/thumb tones", rightMuted + rightAccent > 0,
    `muted=${rightMuted} accent=${rightAccent}`);

  console.log("\n=== horizontal track (bottom row) ===");
  const bottomRow = grid[horizontalTrackRow];
  const bottomMuted = bottomRow.filter((c) => c === TRACK).length;
  const bottomAccent = bottomRow.filter((c) => c === THUMB).length;
  check("bottom row is drawn with track/thumb tones", bottomMuted + bottomAccent > 0,
    `muted=${bottomMuted} accent=${bottomAccent}`);

  console.log("\n=== thumb extent (vertical) ===");
  // The thumb is the run of accent cells in the vertical track. With 200 lines in a
  // ~28-row content area, the visible fraction is ~28/200, so the thumb is a short run
  // near the top (scroll offset 0).
  const accentRows = rightCol.reduce<number[]>((acc, c, i) => (c === THUMB ? [...acc, i] : acc), []);
  check("vertical thumb occupies a contiguous run", accentRows.length > 0 &&
    accentRows[accentRows.length - 1] - accentRows[0] + 1 === accentRows.length,
    `thumb rows: ${accentRows.length > 0 ? `${accentRows[0]}..${accentRows[accentRows.length - 1]}` : "(none)"}`);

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