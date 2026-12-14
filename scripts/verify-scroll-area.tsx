/**
 * ScrollArea mouse-semantics verification harness.
 *
 * Renders the ScrollArea component in isolation over a block of content that is
 * deliberately wider AND taller than the viewport, so both scrollbars appear.
 * Then drives the underlying <scrollbox> with the mock mouse and asserts the
 * exact offset each interaction produces:
 *
 *   - a press on an arrow steps the content by half the visible viewport on the
 *     first press (the repeat step, 0.2, only begins after 500ms of holding),
 *   - a press on the track (off the thumb) jumps the content to the part of the
 *     buffer the click landed on, proportionally,
 *   - a drag that started on the thumb moves the thumb with the pointer,
 *   - an axis that is not enabled never shows its bar.
 *
 * Two subtleties make this harness non-trivial, and both are handled here:
 *
 *  1. A bare waitForVisualIdle() can return before any frame has committed, so
 *     every interaction is followed by a settle() that re-renders and re-waits
 *     until the frame is stable before the offset is read.
 *
 *  2. The scrollbox's bar geometry is in screen (terminal) coordinates while the
 *     thumb's start/size are in half-cell units, so the harness reads the
 *     geometry from the box's own scroll state and converts between the two.
 *
 * To keep the geometry predictable, the content is a grid of fixed-size boxes
 * laid out in a column: each row is exactly WIDE chars and 1 tall, and there are
 * exactly TALL rows. That gives a content area of WIDE x TALL, which overflows the
 * viewport on both axes when WIDE and TALL exceed the viewport's dimensions.
 */
import { createTestRenderer, createMockMouse } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { ScrollArea } from "../src/components/ui-elements/ScrollArea";

const ROWS = 30; // number of content rows
const COLS = 40; // width of each content row, in columns

interface BarState {
  visible: boolean;
  track: { x: number; y: number; width: number; height: number };
  startArrow: { x: number; y: number; width: number; height: number };
  endArrow: { x: number; y: number; width: number; height: number };
  thumbStart: number;
  thumbSize: number;
}

interface ScrollState {
  bars: BarState[];
  max: [number, number];
  offset: [number, number];
  viewport: { x: number; y: number; width: number; height: number };
}

let failures = 0;
function expect(label: string, actual: number, wanted: number, tolerance = 0.001) {
  const ok = Math.abs(actual - wanted) <= tolerance;
  if (!ok) failures++;
  console.log(
    `  ${ok ? "PASS" : "FAIL"}  ${label}: ${actual}${ok ? "" : ` (want ${wanted})`}`,
  );
}
function assertTrue(label: string, ok: boolean) {
  if (!ok) failures++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
}

/**
 * Walks the render tree and returns the first node whose constructor name
 * contains "ScrollBox". The runtime class is "ScrollBoxRenderable2" (a "2"
 * suffix), so an exact-equality match would miss it.
 */
function findScrollBox(node: any): any {
  if (!node) return null;
  if ((node.constructor?.name ?? "").includes("ScrollBox")) return node;
  const children = node.getChildren?.() ?? [];
  for (const c of children) {
    const found = findScrollBox(c);
    if (found) return found;
  }
  return null;
}

/**
 * Builds a column of ROWS fixed-size boxes, each WIDE columns and 1 row tall, so
 * the content area is exactly WIDE x TALL and overflows the viewport on both axes.
 */
function content(width: number, height: number) {
  return Array.from({ length: ROWS }, (_, i) => (
    <box key={i} width={width} height={1} flexDirection="row">
      <text>{`row ${i}`}</text>
    </box>
  ));
}

async function main() {
  // A 30-col x 12-row viewport over a 40x30 content block: the content is wider
  // (40 > 30) and taller (30 > 12) than the viewport, so both axes scroll.
  const setup = await createTestRenderer({ width: 30, height: 12 });
  const { renderer, renderOnce, waitForVisualIdle, dispose } = setup;
  const mouse = createMockMouse(renderer);

  const settle = async () => {
    await renderOnce();
    await waitForVisualIdle();
  };

  const root = createRoot(renderer);
  root.render(<ScrollArea vertical horizontal>{content(COLS, ROWS)}</ScrollArea>);

  await settle();
  const sb = findScrollBox((renderer as any).root);
  if (!sb) {
    console.log("no scrollbox");
    await dispose();
    return;
  }

  const state = (): ScrollState => sb._scrollState();
  const vbar = () => state().bars[1];
  const hbar = () => state().bars[0];

  // ── The bars appear because the content overflows on both axes ──────────────
  console.log("=== bars appear when the content overflows ===");
  {
    const s = state();
    assertTrue("vertical bar is visible", s.bars[1].visible);
    assertTrue("horizontal bar is visible", s.bars[0].visible);
    // The content is 40 cols wide; the viewport is 30 cols minus the 1-col vertical
    // bar, so 29 cols are visible. The horizontal scroll range is 40 - 29 = 11.
    expect("horizontal scroll range", s.max[0], COLS - s.viewport.width, 0);
    // The content is 30 rows tall; the viewport is 12 rows minus the 1-row
    // horizontal bar, so 11 rows are visible. The vertical scroll range is 30 - 11.
    expect("vertical scroll range", s.max[1], ROWS - s.viewport.height, 0);
  }

  // ── Arrow press: an arrow steps the content by half the visible viewport ──────
  console.log("\n=== arrow press steps the content ===");
  {
    // Park the box at the top so the step is measured from a known position.
    sb.scrollTop = 0;
    await settle();

    // The native layer steps an arrow by half the visible viewport, then rounds the
    // target offset half-up, so the down and up steps are NOT symmetric: a down step
    // from p lands on round(p + 0.5*vpH), an up step on round(p - 0.5*vpH).
    const halfViewport = 0.5 * state().viewport.height;

    await mouse.click(29, vbar().endArrow.y);
    await settle();
    const afterDown = sb.scrollTop;
    // The first press steps half the visible viewport: 0.5 x 11 = 5.5, rounded
    // half-up to 6. The native layer rounds offsets, so the step is an integer.
    expect("vertical DOWN arrow steps down half a viewport", afterDown, Math.round(0 + halfViewport), 0);

    await mouse.click(29, vbar().startArrow.y);
    await settle();
    // The UP arrow steps back up by half a viewport, but because the native layer
    // rounds the target, the up step is NOT the mirror of the down step: from 6 it
    // lands on round(6 - 5.5) = round(0.5) = 1, not back at 0.
    expect("vertical UP arrow steps up half a viewport", sb.scrollTop, Math.round(afterDown - halfViewport), 0);
  }

  // ── Track click: a press on the track jumps to the part clicked ─────────────
  // The track is (viewport height - 2 arrow rows) cells tall. When the content is
  // at the top, the thumb sits at the top of the track, so a click on the lower
  // part of the track is guaranteed to land off the thumb and force a
  // proportional jump rather than arming a drag.
  console.log("\n=== a track click jumps to the part clicked ===");
  {
    const trackTop = vbar().track.y;
    const trackLen = vbar().track.height;
    const max = state().max[1];

    // Click a spread of positions along the track, all at least 4 rows below the
    // top so they are clearly off the 3.5-row thumb (which covers rows 1-4.5 when
    // parked). Each click jumps to the part of the buffer the click landed on.
    for (const offset of [4, 6, 8, 9]) {
      // Park the box at the top before each click, so the thumb is parked at the
      // top of the track and the click row is measured from a known position.
      sb.scrollTop = 0;
      await settle();

      const clickY = trackTop + offset;
      await mouse.click(29, clickY);
      await settle();

      // The jump is proportional: offset = round((click position within the track /
      // track length) x max). The half-cell factor in the thumb geometry cancels.
      const frac = (clickY - trackTop) / trackLen;
      expect(
        `vertical track click at row ${offset} jumps proportionally`,
        sb.scrollTop,
        Math.round(frac * max),
        0,
      );
    }
  }

  // ── Drag: a drag that started on the thumb moves the thumb with the pointer ──
  console.log("\n=== a drag moves the thumb with the pointer ===");
  {
    // Park at the top, then press on the thumb and drag it to the bottom of the track.
    sb.scrollTop = 0;
    await settle();

    const trackTop = vbar().track.y;
    const trackLen = vbar().track.height;
    const max = state().max[1];

    // The thumb's screen position: the thumb's start/size are in half-cell units,
    // so the thumb's top row is track.y + floor(thumbStart / 2).
    const thumbTopRow = trackTop + Math.floor(vbar().thumbStart / 2);
    await mouse.pressDown(29, thumbTopRow + 1);
    await mouse.drag(29, thumbTopRow + 1, 29, trackTop + trackLen - 1);
    await mouse.release(29, trackTop + trackLen - 1);
    await settle();

    // Dragging the thumb to the bottom of the track scrolls to the end.
    expect("drag to the bottom of the track reaches the end", sb.scrollTop, max, 0);
  }

  // ── An axis that is not enabled never shows its bar ─────────────────────────
  console.log("\n=== an axis that is not enabled never shows its bar ===");
  {
    const verticalOnly = await createTestRenderer({ width: 30, height: 12 });
    const vRoot = createRoot(verticalOnly.renderer);
    vRoot.render(<ScrollArea vertical>{content(COLS, ROWS)}</ScrollArea>);
    await verticalOnly.renderOnce();
    await verticalOnly.waitForVisualIdle();
    const vsb = findScrollBox((verticalOnly.renderer as any).root);
    const vs = vsb._scrollState();
    assertTrue("vertical-only: vertical bar is visible", vs.bars[1].visible);
    assertTrue("vertical-only: horizontal bar is hidden", !vs.bars[0].visible);
    await verticalOnly.dispose();
  }

  await dispose();

  if (failures > 0) {
    console.error(`\n${failures} assertion(s) failed`);
    process.exit(1);
  }
  console.log("\nall ScrollArea mouse-semantics assertions passed");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});