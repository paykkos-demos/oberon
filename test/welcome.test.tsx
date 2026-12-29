import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { act } from "react";
import { ImageRenderable, parseColor, type Renderable } from "@opentui/core";
import { createTestRenderer, type TestRendererSetup } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { palette } from "../src/shared/theme";
import { WelcomeView } from "../src/welcome/WelcomeView";

function findImage(node: Renderable): ImageRenderable | undefined {
  if (node instanceof ImageRenderable) return node;
  for (const child of node.getChildren()) {
    const found = findImage(child);
    if (found) return found;
  }
  return undefined;
}

describe("Welcome screen", () => {
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;
  let image: ImageRenderable;

  const until = async (condition: () => boolean) => {
    for (let i = 0; i < 100 && !condition(); i++) await Bun.sleep(20);
    expect(condition()).toBe(true);
  };

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    setup = await createTestRenderer({ width: 90, height: 40 });
    root = createRoot(setup.renderer);
    act(() => root.render(<WelcomeView onContinue={() => {}} />));
    setup.renderer.start();
    image = findImage(setup.renderer.root)!;
    await until(() => image.source !== undefined);
  });

  afterEach(() => {
    act(() => root.unmount());
    setup.renderer.destroy();
  });

  it("keeps drawing new pictures", async () => {
    const first = image.source;
    await until(() => image.source !== first);
    const second = image.source;
    await until(() => image.source !== second);
  });

  it("blends into the background", async () => {
    await Bun.sleep(900);
    const background = parseColor(palette.background).toInts();
    const line = setup.captureSpans().lines[image.y];
    let x = 0;
    const corner = line.spans.find((span) => (x += span.width) > image.x)!;
    corner.bg.toInts().slice(0, 3).forEach((value, i) => {
      expect(Math.abs(value - background[i])).toBeLessThanOrEqual(3);
    });
  });
});
