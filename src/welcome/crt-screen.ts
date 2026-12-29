export interface ScreenMap {
  sources: Int32Array;
  light: Float32Array;
}

const CURVE = 0.055;
const FRINGE = 0.007;
const EDGE = 0.045;

function fadeAtEdge(position: number): number {
  const inside = Math.min(1, Math.max(0, (1 - Math.abs(position)) / EDGE));
  return inside * inside * (3 - 2 * inside);
}

export function createScreenMap(width: number, height: number): ScreenMap {
  const sources = new Int32Array(width * height * 3);
  const light = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const across = ((x + 0.5) / width) * 2 - 1;
      const down = ((y + 0.5) / height) * 2 - 1;
      const bentX = across * (1 + CURVE * down * down);
      const bentY = down * (1 + CURVE * across * across);
      const distance = across * across + down * down;
      const pixel = y * width + x;

      light[pixel] = fadeAtEdge(bentX) * fadeAtEdge(bentY) * (1.08 - 0.26 * distance);
      for (let c = 0; c < 3; c++) {
        const shifted = bentX + (c - 1) * FRINGE * (0.7 + distance);
        const column = Math.min(width - 1, Math.max(0, Math.floor(((shifted + 1) / 2) * width)));
        const row = Math.min(height - 1, Math.max(0, Math.floor(((bentY + 1) / 2) * height)));
        sources[pixel * 3 + c] = (row * width + column) * 3 + c;
      }
    }
  }
  return { sources, light };
}
