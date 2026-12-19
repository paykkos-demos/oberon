/**
 * Scroll-isolation harness, axis comparison: a bare textarea over 78-column /
 * 200-line content in a 71x30 window, driven through the panel's own
 * `setViewport` + `requestRender` mechanism, and observed on a timeline.
 *
 * For each axis we read the native viewport and the first code row both
 * immediately (synchronously, before any frame) and after the render loop has
 * run, so we can see whether the offset is admitted at all, whether it survives
 * a frame, and whether the drawn content actually shifts.
 */
import { createTestRenderer } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const WIDTH = 80;
const HEIGHT = 30;
const CODE_WIDTH = 71;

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
  const { renderOnce, waitForVisualIdle, captureSpans, mockMouse } = setup;

  const ALPHABET = "abcdefghijklmnopqrstuvwxyz";
  const lines: string[] = [];
  for (let i = 0; i < 200; i++) {
    const rot = ALPHABET.slice(i % 26) + ALPHABET.slice(0, i % 26);
    lines.push(rot.repeat(3));
  }
  const content = lines.join("\n");

  let textareaRef: any = null;
  function App() {
    return (
      <box flexDirection="row" width={WIDTH} height={HEIGHT}>
        <box flexDirection="column" width={CODE_WIDTH + 2} paddingX={1} height={HEIGHT}>
          <textarea
            ref={(r: any) => {
              textareaRef = r;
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
      await sleep(30);
    }
  };
  const report = async (label: string) => {
    await settle();
    const frame: Frame = captureSpans();
    const view = textareaRef?.editorView;
    const vp = view?.getViewport?.();
    const first = rowText(frame.lines[1]);
    const second = rowText(frame.lines[2]);
    console.log(
      `${label}\n    vp=${JSON.stringify(vp)} row1="${first.slice(0, 14)}" row2="${second.slice(0, 14)}"`,
    );
  };

  await settle();
  const view = textareaRef?.editorView;
  if (!view) {
    console.log("no editorView");
    await setup.dispose();
    return;
  }
  console.log("initial vp:", JSON.stringify(view.getViewport()));
  console.log("lineWidthColsMax:", view.getLogicalLineInfo()?.lineWidthColsMax);
  console.log("total virtual lines:", view.getTotalVirtualLineCount());

  // ── Horizontal: setViewport x=1, read synchronously AND after a frame.
  let vp = view.getViewport();
  view.setViewport(1, vp.offsetY, vp.width, vp.height, true);
  textareaRef.requestRender();
  console.log(
    `x=1 (sync):  vp=${JSON.stringify(view.getViewport())} row1="${rowText(captureSpans().lines[1]).slice(0, 14)}"`,
  );
  await report("  x=1 (frame):   ");

  // Reset to the left edge.
  vp = view.getViewport();
  view.setViewport(0, vp.offsetY, vp.width, vp.height, true);
  textareaRef.requestRender();
  await report("x=0 (frame):    ");

  // ── Vertical: setViewport y=1, read synchronously AND after a frame.
  vp = view.getViewport();
  view.setViewport(vp.offsetX, 1, vp.width, vp.height, true);
  textareaRef.requestRender();
  console.log(
    `y=1 (sync):  vp=${JSON.stringify(view.getViewport())} row1="${rowText(captureSpans().lines[1]).slice(0, 14)}"`,
  );
  await report("  y=1 (frame):   ");

  // Reset to the top.
  vp = view.getViewport();
  view.setViewport(vp.offsetX, 0, vp.width, vp.height, true);
  textareaRef.requestRender();
  await report("y=0 (frame):    ");

  await setup.dispose();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});