import { describe, expect, it } from "bun:test";
import { parseColor } from "@opentui/core";
import { palette } from "../src/shared/theme";
import { Crt } from "../src/welcome/crt";
import { loadSceneLayers, type Layer } from "../src/welcome/layers";
import { createPicture, drawLayer, drawScene } from "../src/welcome/scene";
import { coverSize, sceneSize } from "../src/welcome/scene-size";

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
    for (const [width, height] of [[WIDTH, HEIGHT], [120, 30], [30, 90]]) {
      const layers = loadSceneLayers({ width, height });
      let previous: Float32Array | undefined;
      for (let seconds = 0; seconds < 240; seconds += 7) {
        const picture = createPicture(width, height);
        picture.pixels.fill(-1000);
        drawScene(picture, layers, seconds);
        expect(Math.min(...picture.pixels)).toBeGreaterThanOrEqual(0);
        expect(picture.pixels).not.toEqual(previous);
        previous = picture.pixels;
      }
    }
  });

  it("cuts the scene off instead of stretching it", () => {
    const [full, wide] = [{ width: 64, height: 48 }, { width: 64, height: 20 }].map((size) => {
      const picture = createPicture(size.width, size.height);
      drawScene(picture, loadSceneLayers(size), 3);
      return picture.pixels;
    });
    const rows = (48 - 20) / 2;
    const middle = full.subarray(rows * 64 * 3, (rows + 20) * 64 * 3);
    middle.forEach((value, i) => expect(wide[i]).toBeCloseTo(value, 2));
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

    const bright = pixelAt(output, WIDTH / 2, 4)[0];
    crt.show(picture, 2, output, 0.5);
    expect(pixelAt(output, WIDTH / 2, 4)[0]).toBeLessThan(bright * 0.65);
  });
});

describe("sceneSize", () => {
  const terminal = (cellWidth: number, cellHeight: number) => ({
    width: 100,
    height: 40,
    resolution: { width: 100 * cellWidth, height: 40 * cellHeight },
  });

  it("divides the real pixels of the window by a whole number", () => {
    expect(sceneSize(terminal(7, 16))).toEqual({ width: 233, height: 213 });
    expect(sceneSize(terminal(16, 34))).toEqual({ width: 267, height: 227 });
  });

  it("has a size when the terminal does not tell its pixels", () => {
    expect(sceneSize({ width: 100, height: 40, resolution: null })).toEqual({ width: 267, height: 213 });
  });

  it("covers every window in the shape of the scene", () => {
    expect(coverSize({ width: 400, height: 200 })).toEqual({ width: 400, height: 300 });
    expect(coverSize({ width: 200, height: 300 })).toEqual({ width: 400, height: 300 });
  });
});
