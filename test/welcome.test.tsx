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

  /** The scene never stops drawing, and the screen cannot be read while a frame is being sent. */
  const capture = async <T,>(read: () => T): Promise<T> => {
    for (let i = 0; i < 100; i++) {
      try {
        return read();
      } catch (error) {
        if (!String(error).includes("OutputBusy")) throw error;
        await Bun.sleep(5);
      }
    }
    throw new Error("the screen stayed busy");
  };
  const resize = async (width: number, height: number) => {
    act(() => setup.resize(width, height));
    await Bun.sleep(100);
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

  it("shrinks with the window, keeps its shape, and always shows the whole button", async () => {
    for (const [width, height] of [[90, 40], [90, 32], [90, 31], [90, 22], [50, 40], [30, 40], [90, 12], [90, 8], [90, 7], [30, 5], [16, 3]]) {
      await resize(width, height);
      const lines = (await capture(setup.captureCharFrame)).split("\n");
      const y = lines.findIndex((line) => line.includes("│   Continue   │"));
      expect(y).toBeGreaterThan(0);
      const x = lines[y].indexOf("│   Continue   │");
      expect(lines[y - 1].slice(x, x + 16)).toBe(`╭${"─".repeat(14)}╮`);
      expect(lines[y + 1].slice(x, x + 16)).toBe(`╰${"─".repeat(14)}╯`);
      if (height >= 7 && width >= 24) {
        expect(lines[y + 2].slice(x, x + 16).trim()).toBe("");
        expect(lines[y + 3]).toMatch(/╰─{22,}╯/);
        expect(lines.join("")).toContain(" oberon ");
      }
      const scene = findImage(setup.renderer.root);
      if (!scene) continue;
      expect(scene.y + scene.height).toBeLessThan(y - 1);
      expect(Math.abs(scene.width - (scene.height * 64) / 24)).toBeLessThanOrEqual(0.5);
    }
  });

  it("does not start over when the size changes", async () => {
    await Bun.sleep(900);
    await resize(90, 24);
    const scene = findImage(setup.renderer.root)!;
    expect(scene).toBe(image);
    // The switch-on effect would leave the upper part black for 0.7 seconds.
    const row = (await capture(setup.captureSpans)).lines[scene.y + 2].spans;
    const brightest = Math.max(...row.flatMap((span) => [...span.bg.toInts().slice(0, 3), ...span.fg.toInts().slice(0, 3)]));
    expect(brightest).toBeGreaterThan(0x60);
  });

  it("blends into the background", async () => {
    await Bun.sleep(900);
    const background = parseColor(palette.background).toInts();
    const line = (await capture(setup.captureSpans)).lines[image.y];
    let x = 0;
    const corner = line.spans.find((span) => (x += span.width) > image.x)!;
    corner.bg.toInts().slice(0, 3).forEach((value, i) => {
      expect(Math.abs(value - background[i])).toBeLessThanOrEqual(3);
    });
  });
});
