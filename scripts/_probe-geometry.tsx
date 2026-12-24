/** Throwaway geometry probe: dumps the rendered frame with row indices so the
 * content area's exact geometry (where the textarea's visible window starts) is
 * visible, which tells us the real scroll range. */
import { createTestRenderer } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { CodeEditorPanel } from "../src/components/ui-elements/CodeEditorPanel";
import type { EditorTab } from "../src/store/editor";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const WIDTH = 80;
  const HEIGHT = 30;
  const setup = await createTestRenderer({ width: WIDTH, height: HEIGHT });
  const { renderOnce, waitForVisualIdle, dispose } = setup;
  const root = createRoot(setup.renderer);

  const lines: string[] = [];
  for (let i = 0; i < 30; i++) lines.push(`line${i}`);
  const tabs: EditorTab[] = [
    { path: "/tab/a.ts", name: "a.ts", content: lines.join("\n"), filetype: "typescript" },
  ];

  root.render(
    <CodeEditorPanel
      focused
      tabs={tabs}
      activePath="/tab/a.ts"
      scrollOffsets={{}}
      onActivate={() => {}}
      onClose={() => {}}
      onContent={() => {}}
      onScrollOffset={() => {}}
      onSelect={() => {}}
    />,
  );
  for (let i = 0; i < 3; i++) {
    await renderOnce();
    await waitForVisualIdle();
    await sleep(60);
  }

  const frame = setup.captureCharFrame();
  const rows = frame.split("\n");
  rows.forEach((row, i) => {
    console.log(`row ${String(i).padStart(2)}: |${row}|`);
  });

  await dispose();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});