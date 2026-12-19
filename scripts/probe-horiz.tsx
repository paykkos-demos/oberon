/**
 * Decisive probe: does the native side let a horizontal offset persist at all, or
 * does the cursor-follow always clamp it back? We drive the cursor to a known
 * column, set the horizontal offset, and read it back across frames.
 */
import { createTestRenderer } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const WIDTH = 80;
const HEIGHT = 30;

interface Frame {
  cols: number;
  rows: number;
  lines: { spans: { text: string }[] }[];
}
function rowText(line: { spans: { text: string }[] } | undefined): string {
  if (!line) return "";
  return line.spans.map((s) => s.text).join("");
}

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
        <box flexDirection="column" width={WIDTH} height={HEIGHT}>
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
  console.log("cursor:", JSON.stringify(view.getCursor()));

  // Place the cursor at a deep column on line 0 by moving right with the keyboard
  // semantics: set the cursor offset to a position well past the left scroll margin.
  // margin_cols = floor(width * 0.15). width=80 -> 12. Put the cursor at col 30.
  // offset 30 on line 0 == column 30.
  view.setCursorByOffset(30);
  await settle();
  console.log("cursor after setCursorByOffset(30):", JSON.stringify(view.getCursor()));

  let vp = view.getViewport();
  view.setViewport(5, vp.offsetY, vp.width, vp.height, true);
  ta.requestRender();
  await settle();
  vp = view.getViewport();
  const frame: Frame = captureSpans();
  console.log(`after setViewport(x=5): vp.offsetX=${vp.offsetX} row0="${rowText(frame.lines[0]).slice(0, 12)}"`);

  // Now read the offset again without re-setting it, across another frame.
  await settle();
  vp = view.getViewport();
  console.log(`one frame later, without re-setting: vp.offsetX=${vp.offsetX}`);

  await setup.dispose();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});