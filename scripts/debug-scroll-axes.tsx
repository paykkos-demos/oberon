/**
 * Cursor-vs-axis probe: does the native side clamp the horizontal offset back to
 * 0 because the cursor sits at column 0? We move the cursor to a known column
 * with setCursorByOffset, then re-run the horizontal nudge and watch whether the
 * offset survives a frame. We also read the visual cursor the native side reports,
 * so the clamp (if any) is observed from the library's own point of view.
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
  const { renderOnce, waitForVisualIdle, captureSpans } = setup;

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
  const probe = async (label: string) => {
    await settle();
    const frame: Frame = captureSpans();
    const view = textareaRef?.editorView;
    const vp = view?.getViewport?.();
    const r1 = rowText(frame.lines[1]).slice(0, 16);
    console.log(`${label}\n    vp=${JSON.stringify(vp)} row1="${r1}"`);
  };

  await settle();
  const view = textareaRef?.editorView;
  if (!view) {
    console.log("no editorView");
    await setup.dispose();
    return;
  }
  console.log("initial vp:", JSON.stringify(view.getViewport()));
  console.log("cursor (row,col):", JSON.stringify(view.getCursor()));
  console.log("visual cursor:", JSON.stringify(view.getVisualCursor?.() ?? null));

  // ── Baseline: nudge right with the cursor at column 0 ───────────────────
  let vp = view.getViewport();
  view.setViewport(1, vp.offsetY, vp.width, vp.height, true);
  textareaRef.requestRender();
  await probe("x=1, cursor at col 0 (frame): ");

  // ── Move the cursor to column 5 of line 0, then nudge right again ───────
  // setCursorByOffset counts document display cells, one per newline. Line 0 is
  // the first line, so offset 5 lands on the 6th character of line 0.
  view.setCursorByOffset(5);
  await probe("after setCursorByOffset(5):   ");

  vp = view.getViewport();
  view.setViewport(1, vp.offsetY, vp.width, vp.height, true);
  textareaRef.requestRender();
  await probe("x=1, cursor at col 5 (frame): ");

  await setup.dispose();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
