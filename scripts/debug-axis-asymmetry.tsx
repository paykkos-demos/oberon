/**
 * Axis-asymmetry probe: the vertical offset persists regardless of cursor row, but
 * the horizontal one is clamped to the cursor column. We verify both, and check
 * whether the vertical offset survives a frame without the cursor being re-anchored.
 */
import { createTestRenderer } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const WIDTH = 80;
const HEIGHT = 30;

async function main() {
  const setup = await createTestRenderer({ width: WIDTH, height: HEIGHT });
  const { renderOnce, waitForVisualIdle } = setup;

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
    for (let i = 0; i < 4; i++) {
      await renderOnce();
      await waitForVisualIdle();
      await sleep(20);
    }
  };

  await settle();
  const view = ta.editorView;

  // Vertical: cursor at row 0, set offsetY=5. Does it persist?
  let vp = view.getViewport();
  view.setViewport(vp.offsetX, 5, vp.width, vp.height, true);
  ta.requestRender();
  await settle();
  vp = view.getViewport();
  console.log(`[vertical] cursor row=0, setViewport(y=5) -> readback offsetY=${vp.offsetY}, cursor=${JSON.stringify(view.getCursor())}`);

  // Horizontal: cursor still at row 0 col 0, set offsetX=5. Does it persist?
  vp = view.getViewport();
  view.setViewport(5, vp.offsetY, vp.width, vp.height, true);
  ta.requestRender();
  await settle();
  vp = view.getViewport();
  console.log(`[horizontal] cursor col=0, setViewport(x=5) -> readback offsetX=${vp.offsetX}`);

  await setup.dispose();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});