/**
 * Decisive probe: what is the exact relationship between the cursor column and the
 * horizontal offset the native side will accept? We move the cursor to a known column,
 * then try to set an offset, and read back what the native side actually kept.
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
  let view = ta.editorView;
  console.log("initial cursor:", JSON.stringify(view.getCursor()));
  let vp = view.getViewport();
  console.log("initial vp:", JSON.stringify({ x: vp.offsetX, y: vp.offsetY, w: vp.width, h: vp.height }));
  console.log("lineInfo lineWidthColsMax:", view.getLogicalLineInfo().lineWidthColsMax);

  // Try to set a horizontal offset with the cursor at column 0.
  view.setViewport(3, vp.offsetY, vp.width, vp.height, true);
  ta.requestRender();
  await settle();
  vp = view.getViewport();
  console.log(`after setViewport(x=3) with cursor at col 0: vp.offsetX=${vp.offsetX}`);

  // Move the cursor deep, then try to set an offset beyond the cursor column.
  view.setCursorByOffset(10);
  await settle();
  console.log("cursor now:", JSON.stringify(view.getCursor()));
  view.setViewport(7, vp.offsetY, vp.width, vp.height, true);
  ta.requestRender();
  await settle();
  vp = view.getViewport();
  console.log(`after setViewport(x=7) with cursor at col 10: vp.offsetX=${vp.offsetX}`);
  const frame: Frame = captureSpans();
  console.log(`row0="${rowText(frame.lines[1] ?? frame.lines[0]).slice(0, 12)}"`);

  await setup.dispose();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
