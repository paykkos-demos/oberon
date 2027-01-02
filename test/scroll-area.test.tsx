import { afterEach, describe, expect, it } from "bun:test";
import { act, createRef, type RefObject } from "react";
import { ImageRenderable, type ScrollBarRenderable } from "@opentui/core";
import { createRoot } from "@opentui/react";
import { createTestRenderer, type TestRendererSetup } from "@opentui/core/testing";
import { syncBar } from "../src/shared/scroll-bar-element";
import { ScrollArea } from "../src/shared/ScrollArea";
import { palette } from "../src/shared/theme";

describe("ScrollArea", () => {
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  const noop = () => {};
  const area = (vertical: RefObject<ScrollBarRenderable | null>, horizontal: RefObject<ScrollBarRenderable | null>) => (
    <ScrollArea
      verticalBarRef={vertical}
      horizontalBarRef={horizontal}
      focused
      surface={palette.panel}
      onSelect={noop}
      onScrollVertical={noop}
      onScrollHorizontal={noop}
    >
      <text>content</text>
    </ScrollArea>
  );

  afterEach(() => {
    act(() => root.unmount());
    setup.renderer.destroy();
  });

  it("shows no bar before it knows the size of the content", async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    setup = await createTestRenderer({ width: 20, height: 10 });
    root = createRoot(setup.renderer);
    const [vertical, horizontal] = [createRef<ScrollBarRenderable>(), createRef<ScrollBarRenderable>()];
    act(() => root.render(area(vertical, horizontal)));
    await setup.flush();
    expect(setup.captureCharFrame()).toContain("content");
    expect(setup.captureCharFrame()).not.toMatch(/[▲▼◀▶]/);
    syncBar(vertical.current, 50, 10, 0);
    await setup.flush();
    expect(setup.captureCharFrame()).toMatch(/[▲▼]/);
    expect(setup.captureCharFrame()).not.toMatch(/[◀▶]/);
  });

  it("draws the arrows in a terminal with pictures, larger under the pointer, and they still scroll", async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    setup = await createTestRenderer({ width: 20, height: 10 });
    Object.defineProperty(setup.renderer, "capabilities", { value: { kitty_graphics: true } });
    root = createRoot(setup.renderer);
    const [vertical, horizontal] = [createRef<ScrollBarRenderable>(), createRef<ScrollBarRenderable>()];
    act(() => root.render(area(vertical, horizontal)));
    syncBar(vertical.current, 50, 10, 0);
    await setup.flush();
    const arrow = vertical.current!.endArrow;
    const picture = () => arrow.getChildren()[0] as ImageRenderable;
    expect(picture()).toBeInstanceOf(ImageRenderable);
    expect([picture().x, picture().y, picture().width, picture().height]).toEqual([arrow.x, arrow.y, 1, 1]);
    const small = picture().source;
    await act(() => setup.mockMouse.moveTo(arrow.x, arrow.y));
    await setup.flush();
    expect(picture().source).not.toBe(small);
    await act(() => setup.mockMouse.click(arrow.x, arrow.y));
    expect(vertical.current!.scrollPosition).toBe(5);
  });
});
