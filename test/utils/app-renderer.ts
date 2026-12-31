import { createTestRenderer, type TestRendererOptions, type TestRendererSetup } from "@opentui/core/testing";
import { APP_MARGIN } from "../../src/shared/app-area";

type Mouse = TestRendererSetup["mockMouse"];

/** Moves the positions of the mouse from inside the margin to the window. */
function insideMargin(mouse: Mouse): Mouse {
  const m = APP_MARGIN;
  return {
    ...mouse,
    moveTo: (x, y, ...rest) => mouse.moveTo(x + m, y + m, ...rest),
    click: (x, y, ...rest) => mouse.click(x + m, y + m, ...rest),
    doubleClick: (x, y, ...rest) => mouse.doubleClick(x + m, y + m, ...rest),
    pressDown: (x, y, ...rest) => mouse.pressDown(x + m, y + m, ...rest),
    release: (x, y, ...rest) => mouse.release(x + m, y + m, ...rest),
    drag: (fromX, fromY, toX, toY, ...rest) => mouse.drag(fromX + m, fromY + m, toX + m, toY + m, ...rest),
    scroll: (x, y, ...rest) => mouse.scroll(x + m, y + m, ...rest),
    emitMouseEvent: (type, x, y, ...rest) => mouse.emitMouseEvent(type, x + m, y + m, ...rest),
  };
}

/**
 * A renderer for tests that mount the whole `App`. Its size, its frames and the positions of the mouse are those inside
 * the margin, so the tests do not depend on it. `app-margin.test.tsx` tests the margin itself.
 */
export async function createAppRenderer(options: TestRendererOptions & { width: number; height: number }): Promise<TestRendererSetup> {
  const outer = 2 * APP_MARGIN;
  const setup = await createTestRenderer({ ...options, width: options.width + outer, height: options.height + outer });
  return {
    ...setup,
    mockMouse: insideMargin(setup.mockMouse),
    resize: (width, height) => setup.resize(width + outer, height + outer),
    captureCharFrame: () => {
      const rows = setup.captureCharFrame().split("\n");
      // The frame ends with an empty line.
      const inner = rows.slice(APP_MARGIN, -1 - APP_MARGIN).map((row) => row.slice(APP_MARGIN, -APP_MARGIN));
      return `${inner.join("\n")}\n`;
    },
    captureSpans: () => {
      const frame = setup.captureSpans();
      const lines = frame.lines.slice(APP_MARGIN, -APP_MARGIN).map((line) => {
        const spans = line.spans.map((span) => ({ ...span }));
        const [first, last] = [spans[0], spans.at(-1)!];
        first.text = first.text.slice(APP_MARGIN);
        first.width -= APP_MARGIN;
        last.text = last.text.slice(0, -APP_MARGIN);
        last.width -= APP_MARGIN;
        return { ...line, spans: spans.filter(({ width }) => width > 0) };
      });
      return { ...frame, cols: frame.cols - outer, rows: frame.rows - outer, lines };
    },
  };
}
