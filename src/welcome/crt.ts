import { parseColor } from "@opentui/core";
import { palette } from "../shared/theme";
import { createScreenMap } from "./crt-screen";
import type { Picture } from "./scene";

const SWITCH_ON_SECONDS = 0.7;
const GLITCH_EVERY = 9;
const GLITCH_SECONDS = 0.22;
const AFTERGLOW = 0.35;
const SCANLINE = 0.74;
const NOISE = 20;
const NOISE_LENGTH = 65_536;

function rowShift(row: number, seconds: number, height: number): number {
  const sinceGlitch = seconds % GLITCH_EVERY;
  if (seconds < GLITCH_EVERY || sinceGlitch > GLITCH_SECONDS) return 0;
  const center = ((Math.floor(seconds / GLITCH_EVERY) * 0.37) % 1) * height;
  const near = 1 - Math.abs(row - center) / (height * 0.12);
  return near > 0 ? Math.round(near * 0.05 * height * Math.sin(row * 1.7 + seconds * 60)) : 0;
}

export class Crt {
  private readonly map;
  private readonly glow: Float32Array;
  private readonly noise = Float32Array.from({ length: NOISE_LENGTH }, () => (Math.random() - 0.5) * NOISE);
  private readonly black = parseColor(palette.background).toInts();

  constructor(
    private readonly width: number,
    private readonly height: number,
  ) {
    this.map = createScreenMap(width, height);
    this.glow = new Float32Array(width * height * 3);
  }

  show(picture: Picture, seconds: number, output: Uint8Array, brightness = 1): void {
    const { width, height, glow, noise, black } = this;
    const { sources, light } = this.map;
    const open = Math.min(1, seconds / SWITCH_ON_SECONDS) ** 3;
    const flash = 1 + (1 - open) * 1.5;
    let grain = Math.floor(Math.random() * NOISE_LENGTH);

    for (let y = 0; y < height; y++) {
      const stretched = Math.round(height / 2 + (y - height / 2) / Math.max(open, 0.01));
      const visible = stretched >= 0 && stretched < height;
      const shift = rowShift(y, seconds, height) * 3;
      const bar = 1 + 0.07 * Math.sin((y / height + seconds * 0.35) * Math.PI * 2);
      const rowLight = (y % 2 === 0 ? 1 : SCANLINE) * bar * flash * 1.18;

      for (let x = 0; x < width; x++) {
        const pixel = y * width + x;
        const from = (stretched * width + x) * 3;
        const lightHere = visible ? light[pixel] * rowLight : 0;
        const speck = noise[grain++ & (NOISE_LENGTH - 1)];
        for (let c = 0; c < 3; c++) {
          const at = pixel * 3 + c;
          const lit = visible ? picture.pixels[sources[from + c] + shift] || 0 : 0;
          glow[at] = Math.max(lit, lit * (1 - AFTERGLOW) + glow[at] * AFTERGLOW);
          const value = Math.min(255, Math.max(0, (glow[at] + speck + 2) * lightHere));
          output[pixel * 4 + c] = (black[c] + (value * (255 - black[c])) / 255) * brightness;
        }
        output[pixel * 4 + 3] = 255;
      }
    }
  }
}
