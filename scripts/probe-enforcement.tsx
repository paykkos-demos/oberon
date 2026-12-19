/**
 * Systematic probe: map the native side's enforcement of the horizontal offset.
 * For each (cursor column, requested offset) pair, record what the native side
 * keeps — synchronously, and after frames pass.
 */
import { createTestRenderer } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const WIDTH = 80;
const HEIGHT = 30;

async function main() {
  const setup = await createTestRenderer({ width: WIDTH, height: HEIGHT });
  const { renderOnce, waitForVisualIdle, captureSpans } = setup;

  const ALPHABET = "abcdefghijklmnopqrstuvwxyz";
  const lines: string[] = [];
  for (let i = 0; i < 200; i++) {
    const rot = ALPHABET.slice(i % 26) + ALPHABET.slice(0, i % 26);
    lines.push(rot.repeat(3));
  }
  const content = lines.join("\n");

  let ta: any = null;
  function App() {
    return (
      <box flexDirection="row" width={WIDTH} height={HEIGHT}>
        <textarea
          ref={(r: any) => {
            ta = r;
          }}
          focused={true}
          initialValue={content}
          wrapMode="none"
          flexGrow={1}
          flexShrink={1}
          flexBasis={0}
          minHeight={0}
        />
      </box>
    );
  }
  const root = createRoot(setup.renderer);
  root.render(<App />);

  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      await renderOnce();
      await waitForVisualIdle();
      await sleep(10);
    }
  };
  const snap = () => {
    const vp = ta.editorView.getViewport();
    const cur = ta.editBuffer.getCursorPosition();
    return `vp={x:${vp.offsetX},y:${vp.offsetY}} cursor={row:${cur.row},col:${cur.col}}`;
  };

  await settle();
  console.log("initial:", snap());

  // Sweep: with the cursor at col 0, request offsets 0..10 and read back after frames.
  for (let x = 0; x <= 10; x += 5) {
    const vp = ta.editorView.getViewport();
    ta.editorView.setViewport(x, vp.offsetY, vp.width, vp.height, true);
    const sync = snap();
    await settle();
    console.log(`[cursor col 0] request x=${x}: sync ${sync} -> settled ${snap()}`);
  }

  // Move the cursor to col 30 via the view API, then request offsets around it.
  ta.editorView.setCursorByOffset(30);
  await settle();
  console.log("after setCursorByOffset(30):", snap());

  const view = ta.editorView;

  for (const x of [0, 5, 10, 29, 30, 31, 40]) {
    const vp = view.getViewport();
    view.setViewport(x, vp.offsetY, vp.width, vp.height, true);
    await settle();
    console.log(`[cursor col 30] request x=${x}: settled ${snap()}`);
  }

  await setup.dispose();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
