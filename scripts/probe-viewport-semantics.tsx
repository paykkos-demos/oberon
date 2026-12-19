/**
 * Controlled probe: what does setViewport(x, y, w, h, moveCursor) do to the cursor,
 * and does the vertical offset persist without re-anchoring? Every reading is taken
 * synchronously around the call, before any frame can run.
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
    for (let i = 0; i < 4; i++) {
      await renderOnce();
      await waitForVisualIdle();
      await sleep(20);
    }
  };
  const snap = (tag: string) => {
    const vp = ta.editorView.getViewport();
    const cur = ta.editBuffer.getCursorPosition();
    console.log(
      `${tag}: vp={x:${vp.offsetX},y:${vp.offsetY},w:${vp.width},h:${vp.height}} cursor={row:${cur.row},col:${cur.col},offset:${cur.offset}}`,
    );
  };

  await settle();
  snap("initial");

  // 1. Vertical: set offsetY=5 with moveCursor=true. Read synchronously, then after settle.
  let vp = ta.editorView.getViewport();
  ta.editorView.setViewport(vp.offsetX, 5, vp.width, vp.height, true);
  snap("after setViewport(y=5, moveCursor=true), sync");
  await settle();
  snap("after settle");

  // 2. Does the vertical offset persist on its own, without any cursor re-anchoring?
  await settle();
  snap("one more settle");

  // 3. Horizontal: cursor at col 0, set offsetX=5.
  vp = ta.editorView.getViewport();
  ta.editorView.setViewport(5, vp.offsetY, vp.width, vp.height, true);
  snap("after setViewport(x=5), sync");
  await settle();
  snap("after settle");

  // 5. Move the cursor to col 30 (document position), then set the offset again.
  const cur = ta.editBuffer.getCursorPosition();
  console.log("cursor via editBuffer:", JSON.stringify(cur));

  await setup.dispose();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
