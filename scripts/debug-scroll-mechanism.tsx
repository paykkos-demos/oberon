/**
 * Mechanism probe: what exactly clamps the horizontal offset, and does the
 * `moveCursor` flag change it? We drive the cursor to known columns, set the
 * horizontal offset via setViewport, and read it back across frames.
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
  const row0 = async () => {
    await settle();
    const f: Frame = captureSpans();
    return rowText(f.lines[0]);
  };

  await settle();
  const view = ta.editorView;

  // ── Case 1: cursor at col 0, setViewport(x=5) ─────────────────────────
  console.log("cursor:", JSON.stringify(view.getCursor()));
  let vp = view.getViewport();
  view.setViewport(5, vp.offsetY, vp.width, vp.height, true);
  ta.requestRender();
  await settle();
  vp = view.getViewport();
  console.log(`[cursor=0, moveCursor=true] readback offsetX=${vp.offsetX} row0="${rowText(captureSpans().lines[0]).slice(0, 12)}"`);

  // ── Case 2: cursor back to col 0, setViewport(x=5) with moveCursor=false ──
  view.setCursorByOffset(0);
  await settle();
  vp = view.getViewport();
  view.setViewport(5, vp.offsetY, vp.width, vp.height, false);
  ta.requestRender();
  await settle();
  vp = view.getViewport();
  console.log(`[cursor=0, moveCursor=false] readback offsetX=${vp.offsetX} row0="${rowText(captureSpans().lines[0]).slice(0, 12)}"`);

  // ── Case 3: cursor at col 30, setViewport(x=5) with moveCursor=false ──
  view.setCursorByOffset(30);
  await settle();
  vp = view.getViewport();
  view.setViewport(5, vp.offsetY, vp.width, vp.height, false);
  ta.requestRender();
  await settle();
  vp = view.getViewport();
  console.log(`[cursor=30, moveCursor=false] readback offsetX=${vp.offsetX} row0="${rowText(captureSpans().lines[0]).slice(0, 12)}"`);

  // ── Case 4: does the offset persist across a settle without re-setting? ──
  await settle();
  vp = view.getViewport();
  console.log(`[no re-set, one more settle] readback offsetX=${vp.offsetX}`);

  await setup.dispose();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});