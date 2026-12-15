/**
 * Diagnostic: dump the full rendered frame as a tone map so we can see exactly
 * where the textarea, the vertical track, and the horizontal track land.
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

function hex(color: { toInts(): number[] }): string {
  const [r, g, b] = color.toInts();
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`.toLowerCase();
}

async function main() {
  const WIDTH = 60;
  const HEIGHT = 30;
  const setup = await createTestRenderer({ width: WIDTH, height: HEIGHT });
  const { renderOnce, waitForVisualIdle, captureSpans, dispose } = setup;

  const lines: string[] = [];
  for (let i = 0; i < 200; i++) lines.push(`const line${i} = ${i}; // sample source`);
  const content = lines.join("\n");

  const root = createRoot(setup.renderer);
  root.render(<CodeEditorPanel focused content={content} filetype="typescript" onSelect={() => {}} />);

  await renderOnce();
  await waitForVisualIdle();
  await sleep(150);
  await waitForVisualIdle();

  const frame = captureSpans();

  const TRACK = hex({ toInts: () => [0x56, 0x5f, 0x89] } as never);
  const THUMB = hex({ toInts: () => [0x7a, 0xa2, 0xf7] } as never);
  const SURFACE = hex({ toInts: () => [0x1f, 0x23, 0x35] } as never);
  const PANEL = hex({ toInts: () => [0x16, 0x19, 0x26] } as never);

  const grid: string[][] = [];
  for (let y = 0; y < frame.rows; y++) {
    const line = frame.lines[y];
    const row: string[] = new Array(frame.cols).fill("");
    let x = 0;
    if (line) {
      for (const span of line.spans) {
        const bg = hex(span.bg);
        for (let i = 0; i < span.width && x < frame.cols; i++, x++) row[x] = bg;
      }
    }
    const last = [...row].reverse().find((c) => c !== "") ?? "";
    for (; x < frame.cols; x++) row[x] = last;
    grid.push(row);
  }

  const glyph = (c: string) => (c === TRACK ? "V" : c === THUMB ? "H" : c === SURFACE ? "s" : c === PANEL ? "p" : "?");

  console.log(`frame: ${frame.cols}x${frame.rows}`);
  console.log("\n=== full frame tone map (V/H=track|thumb tones, s=surfaceFocus, p=panel) ===");
  for (let y = 0; y < frame.rows; y++) {
    console.log(`y=${String(y).padStart(2)} |${grid[y].map(glyph).join("")}|`);
  }

  const counts = new Map<string, number>();
  for (const row of grid) for (const c of row) if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
  console.log("\n=== tone counts ===");
  for (const [c, n] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
    const tag = c === TRACK ? "  <- track (muted)" : c === THUMB ? "  <- thumb (accent)" : c === SURFACE ? "  <- surfaceFocus" : c === PANEL ? "  <- panel" : "";
    console.log(`  ${c}: ${n}${tag}`);
  }

  await dispose();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});