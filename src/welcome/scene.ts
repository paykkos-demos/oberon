import type { Layer, SceneLayers } from "./layers";
import { coverSize } from "./scene-size";

export interface Picture {
  width: number;
  height: number;
  pixels: Float32Array;
}

export function createPicture(width: number, height: number): Picture {
  return { width, height, pixels: new Float32Array(width * height * 3) };
}

export function drawLayer(target: Picture, layer: Layer, left: number, top: number, scale = 1): void {
  const { pixels: from, width: layerWidth } = layer;
  const firstX = Math.max(0, Math.ceil(left));
  const lastX = Math.min(target.width - 1, Math.floor(left + (layer.width - 2) * scale));
  const firstY = Math.max(0, Math.ceil(top));
  const lastY = Math.min(target.height - 1, Math.floor(top + (layer.height - 2) * scale));

  for (let y = firstY; y <= lastY; y++) {
    const layerY = (y - top) / scale;
    const row = Math.floor(layerY);
    const down = layerY - row;
    for (let x = firstX; x <= lastX; x++) {
      const layerX = (x - left) / scale;
      const column = Math.floor(layerX);
      const right = layerX - column;
      const a = (row * layerWidth + column) * 4;
      const b = a + layerWidth * 4;
      const wa = (1 - right) * (1 - down);
      const wb = right * (1 - down);
      const wc = (1 - right) * down;
      const wd = right * down;
      const alpha = from[a + 3] * wa + from[a + 7] * wb + from[b + 3] * wc + from[b + 7] * wd;
      if (alpha === 0) continue;
      const to = (y * target.width + x) * 3;
      for (let c = 0; c < 3; c++) {
        const color = from[a + c] * wa + from[a + 4 + c] * wb + from[b + c] * wc + from[b + 4 + c] * wd;
        target.pixels[to + c] = target.pixels[to + c] * (1 - alpha) + color;
      }
    }
  }
}

function wave(seconds: number, period: number, start = 0): number {
  return Math.sin((seconds / period + start) * Math.PI * 2);
}

export function drawScene(target: Picture, layers: SceneLayers, seconds: number): void {
  // The scene keeps its shape, and its middle stays in the middle of the frame.
  const { width, height } = coverSize(target);
  const middleX = target.width / 2;
  const middleY = target.height / 2;
  const swayX = wave(seconds, 41) * height;
  const swayY = wave(seconds, 29, 0.2) * height;
  const { stars, uranus, moon } = layers;

  drawLayer(target, stars, middleX - stars.width / 2 + swayX * 0.03, middleY - stars.height / 2 + swayY * 0.02);
  drawLayer(
    target,
    uranus,
    middleX - width * 0.2 - uranus.width / 2 + swayX * 0.06,
    middleY - height * 0.03 - uranus.height / 2 + swayY * 0.035,
  );

  const scale = 0.86 + 0.12 * wave(seconds, 53, 0.1);
  drawLayer(
    target,
    moon,
    middleX + width * 0.16 - (moon.width * scale) / 2 + swayX * 0.12,
    middleY + height * 0.08 - (moon.height * scale) / 2 + swayY * 0.09,
    scale,
  );
}
