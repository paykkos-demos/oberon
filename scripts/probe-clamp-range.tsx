/**
 * Decisive probe: is the horizontal clamp a function of the cursor column alone,
 * or does the offset persist when the cursor is NOT at the edge? We park the cursor
 * at a known column, set an offset, and watch whether the offset survives frames.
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

  // Park the cursor at column 40 (via setCursorByOffset: offset 40 = row 0 col 40).
  ta.editorView.setCursorByOffset(40);
  await settle();
  console.log("cursor parked at col 40:", snap());

  // Now set offsets and see which survive.
  for (const x of [0, 10, 24, 25, 30]) {
    const vp = ta.editorView.getViewport();
    ta.editorView.setViewport(x, vp.offsetY, vp.width, vp.height, true);
    const sync = snap();
    await settle();
    console.log(`request x=${x}: sync ${sync} -> settled ${snap()}`);
  }

  await setup.dispose();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
