import { afterEach, describe, expect, it } from "bun:test";
import { act } from "react";
import { ImageRenderable, type NativeImage, type Renderable } from "@opentui/core";
import { createTestRenderer } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { palette } from "../src/shared/theme";
import { FramePlayer } from "../src/welcome/FramePlayer";
import { loadFrames, renderFrame } from "../src/welcome/frame-image";
import { hexToRgb } from "../src/welcome/image-levels";
import { startRowSweep } from "../src/welcome/row-sweep";

describe("startRowSweep", () => {
  let stop = () => {};
  afterEach(() => stop());

  function sweep(rows: number, durationMs: number) {
    const strips: { top: number; height: number }[] = [];
    const shown: number[] = [];
    let disposed = 0;
    const image = {
      extract: (area: { top: number; height: number }) => {
        strips.push({ top: area.top, height: area.height });
        return {};
      },
      dispose: () => disposed++,
    } as unknown as NativeImage;
    stop = startRowSweep({ image, pixelWidth: 8, pixelHeight: 10, rows, durationMs, onRow: (row) => shown.push(row) });
    return { strips, shown, disposals: () => disposed };
  }

  it("shows every row once, covers every pixel, and frees the image", async () => {
    const { strips, shown, disposals } = sweep(3, 30);
    expect(shown).toEqual([0]);
    await Bun.sleep(120);
    expect(shown).toEqual([0, 1, 2]);
    expect(strips).toEqual([
      { top: 0, height: 3 },
      { top: 3, height: 4 },
      { top: 7, height: 3 },
    ]);
    expect(disposals()).toBe(1);
  });

  it("stops early, and frees the image only once", async () => {
    const { shown, disposals } = sweep(3, 90);
    stop();
    stop();
    await Bun.sleep(120);
    expect(shown).toEqual([0]);
    expect(disposals()).toBe(1);
  });
});

describe("frame images", () => {
  it("scales a frame and matches its black to the background", () => {
    const frames = loadFrames();
    expect(frames.length).toBeGreaterThan(1);
    const image = renderFrame(frames[0], 40, 20);
    const { data, width, height } = image.raw("rgba8");
    image.dispose();
    expect([width, height]).toEqual([40, 20]);
    const darkest = [0, 1, 2].map((channel) => Math.min(...data.filter((_, i) => i % 4 === channel)));
    darkest.forEach((value, channel) => {
      expect(value).toBeGreaterThanOrEqual(hexToRgb(palette.background)[channel]);
    });
  });
});

describe("FramePlayer", () => {
  it("fills every row with a strip of the frame", async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const setup = await createTestRenderer({ width: 40, height: 10 });
    Object.defineProperty(setup.renderer, "resolution", { value: { width: 400, height: 200 } });
    const root = createRoot(setup.renderer);
    act(() => root.render(<FramePlayer width={20} height={5} />));
    await Bun.sleep(300);
    const images = (node: Renderable): ImageRenderable[] =>
      node instanceof ImageRenderable ? [node] : node.getChildren().flatMap((child) => images(child));
    const rows = images(setup.renderer.root);
    expect(rows).toHaveLength(5);
    expect(rows.every((row) => Boolean(row.source))).toBe(true);
    act(() => root.unmount());
    setup.renderer.destroy();
  });
});
