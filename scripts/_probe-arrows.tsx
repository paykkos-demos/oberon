import { createTestRenderer } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { CodeEditorPanel } from "../src/components/ui-elements/CodeEditorPanel";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const WIDTH = 60;
  const HEIGHT = 30;
  const setup = await createTestRenderer({ width: WIDTH, height: HEIGHT });
  const root = createRoot(setup.renderer);

  const lines: string[] = [];
  for (let i = 0; i < 200; i++) lines.push(`const line${i} = ${i}; // sample source`);
  const content = lines.join("\n");

  root.render(<CodeEditorPanel focused content={content} filetype="typescript" onSelect={() => {}} />);
  await setup.renderOnce();
  await setup.waitForVisualIdle();
  await sleep(150);
  await setup.waitForVisualIdle();

  const frame = setup.captureSpans();
  console.log(`frame: ${frame.cols}x${frame.rows}`);
  for (let y = 0; y < frame.rows; y++) {
    const line = frame.lines[y];
    let text = "";
    if (line) for (const span of line.spans) text += span.text;
    // show only the rightmost 6 columns and the bottom 2 rows in detail
    const tail = text.slice(-6);
    console.log(`row ${String(y).padStart(2)}: |${text}|`);
    void tail;
  }
  await setup.dispose();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
