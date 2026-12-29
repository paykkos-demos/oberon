import { describe, expect, it } from "bun:test";
import { parseColor } from "@opentui/core";
import { palette } from "../src/shared/theme";
import { Crt } from "../src/welcome/crt";
import { loadSceneLayers, type Layer } from "../src/welcome/layers";
import { createPicture, drawLayer, drawScene } from "../src/welcome/scene";
import { sceneSize } from "../src/welcome/scene-size";

const WIDTH = 64;
const HEIGHT = 48;

function plainLayer(size: number, color: number, alpha: number): Layer {
  const pixels = new Float32Array(size * size * 4);
  for (let i = 0; i < pixels.length; i += 4) pixels.set([color * alpha, color * alpha, color * alpha, alpha], i);
  return { width: size, height: size, pixels };
}

describe("drawLayer", () => {
  it("mixes a see-through layer with what is behind it", () => {
    const picture = createPicture(8, 8);
    picture.pixels.fill(100);
    drawLayer(picture, plainLayer(20, 200, 0.5), -4, -4);
    for (const value of picture.pixels) expect(value).toBeCloseTo(150);
  });

  it("draws only the part that is inside the picture", () => {
    const picture = createPicture(8, 8);
    drawLayer(picture, plainLayer(6, 200, 1), 5, 5);
    drawLayer(picture, plainLayer(6, 200, 1), 50, -50);
    expect(picture.pixels[0]).toBe(0);
    expect(picture.pixels.at(-1)).toBeCloseTo(200);
  });
});

describe("drawScene", () => {
  it("fills the whole picture at every moment and keeps moving", () => {
    const layers = loadSceneLayers(WIDTH, HEIGHT);
    let previous: Float32Array | undefined;
    for (let seconds = 0; seconds < 240; seconds += 7) {
      const picture = createPicture(WIDTH, HEIGHT);
      picture.pixels.fill(-1000);
      drawScene(picture, layers, seconds);
      expect(Math.min(...picture.pixels)).toBeGreaterThanOrEqual(0);
      expect(picture.pixels).not.toEqual(previous);
      previous = picture.pixels;
    }
  });
});

describe("Crt", () => {
  const background = parseColor(palette.background).toInts().slice(0, 3);
  const pixelAt = (output: Uint8Array, x: number, y: number) => [
    ...output.subarray((y * WIDTH + x) * 4, (y * WIDTH + x) * 4 + 3),
  ];

  it("starts dark, then lights up, and keeps its corners in the background color", () => {
    const crt = new Crt(WIDTH, HEIGHT);
    const picture = createPicture(WIDTH, HEIGHT);
    picture.pixels.fill(200);
    const output = new Uint8Array(WIDTH * HEIGHT * 4);

    crt.show(picture, 0, output);
    expect(pixelAt(output, WIDTH / 2, 4)).toEqual(background);

    crt.show(picture, 2, output);
    expect(pixelAt(output, WIDTH / 2, 4)[0]).toBeGreaterThan(100);
    pixelAt(output, 0, 0).forEach((value, i) => expect(Math.abs(value - background[i])).toBeLessThanOrEqual(3));
  });
});

describe("sceneSize", () => {
  const terminal = (cellWidth: number, cellHeight: number) => ({
    width: 100,
    height: 40,
    resolution: { width: 100 * cellWidth, height: 40 * cellHeight },
  });

  it("divides the real pixels by a whole number", () => {
    expect(sceneSize(64, 24, terminal(7, 16))).toEqual({ width: 224, height: 192 });
    expect(sceneSize(64, 24, terminal(16, 34))).toEqual({ width: 256, height: 204 });
  });

  it("has a size when the terminal does not tell its pixels", () => {
    expect(sceneSize(64, 24, { width: 100, height: 40, resolution: null })).toEqual({ width: 256, height: 192 });
  });
});
