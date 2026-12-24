/**
 * Throwaway geometry probe: renders CodeEditorPanel with overflow on both axes and
 * dumps the captured frame row by row, plus the per-cell background of the last few
 * rows, so the horizontal track's exact geometry (and any gap below it) is visible.
 */
import { createTestRenderer } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { CodeEditorPanel } from "../src/components/ui-elements/CodeEditorPanel";
import type { EditorTab } from "../src/store/editor";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const WIDTH = 80;
  const HEIGHT = 20;
  const setup = await createTestRenderer({ width: WIDTH, height: HEIGHT });

  const lines: string[] = [];
  for (let i = 0; i < 60; i++) {
    // Pad well past the visible width so the horizontal axis really overflows.
    lines.push(`const line${i} = ${i}; // ${"sample-source-that-is-very-long-and-keeps-going ".repeat(4)}${i}`);
  }
  const tabs: EditorTab[] = [
    { path: "/tmp/sample.ts", name: "sample.ts", content: lines.join("\n"), filetype: "typescript" },
  ];

  const root = createRoot(setup.renderer);
  root.render(
    <CodeEditorPanel
      focused
      tabs={tabs}
      activePath="/tmp/sample.ts"
      onActivate={() => {}}
      onClose={() => {}}
      onContent={() => {}}
      onSelect={() => {}}
    />,
  );
  await setup.renderOnce();
  await setup.waitForVisualIdle();
  await sleep(150);
  await setup.waitForVisualIdle();

  const frame = setup.captureCharFrame();
  console.log("=== char frame ===");
  console.log(frame);
  console.log("=== end char frame ===\n");

  const spans = setup.captureSpans();
  console.log(`frame: ${spans.cols}x${spans.rows}\n`);
  for (let y = 0; y < spans.rows; y++) {
    const line = spans.lines[y];
    const cells: string[] = [];
    if (line) {
      for (const span of line.spans) {
        const bg = span.bg ? `#${[...span.bg.toInts()].map((v: number) => v.toString(16).padStart(2, "0")).join("")}` : "none";
        for (let i = 0; i < span.text.length; i++) cells.push(`${span.text[i]}:${bg}`);
      }
    }
    while (cells.length < spans.cols) cells.push(" :none");
    console.log(`row ${String(y).padStart(2)}: ${cells.slice(0, spans.cols).join(" ")}`);
  }

  await setup.dispose();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});