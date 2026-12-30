import { afterEach, describe, expect, it } from "bun:test";
import { act, createRef } from "react";
import type { ScrollBarRenderable } from "@opentui/core";
import { createRoot } from "@opentui/react";
import { createTestRenderer, type TestRendererSetup } from "@opentui/core/testing";
import { syncBar } from "../src/shared/scroll-bar-element";
import { ScrollArea } from "../src/shared/ScrollArea";
import { palette } from "../src/shared/theme";

describe("ScrollArea", () => {
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  afterEach(() => {
    act(() => root.unmount());
    setup.renderer.destroy();
  });

  it("shows no bar before it knows the size of the content", async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    setup = await createTestRenderer({ width: 20, height: 10 });
    root = createRoot(setup.renderer);
    const [vertical, horizontal] = [createRef<ScrollBarRenderable>(), createRef<ScrollBarRenderable>()];
    const noop = () => {};
    act(() =>
      root.render(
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
        </ScrollArea>,
      ),
    );
    await setup.flush();
    expect(setup.captureCharFrame()).toContain("content");
    expect(setup.captureCharFrame()).not.toMatch(/[▲▼◀▶]/);
    syncBar(vertical.current, 50, 10, 0);
    await setup.flush();
    expect(setup.captureCharFrame()).toMatch(/[▲▼]/);
    expect(setup.captureCharFrame()).not.toMatch(/[◀▶]/);
  });
});
