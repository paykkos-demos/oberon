/**
 * Black-point levels adjustment for raw RGBA pixel buffers.
 *
 * The frame player lifts each frame's black point to the palette's background
 * level before display, so the video's blacks sit on the same level as the
 * app's background instead of pure black. This module holds the pixel math for
 * that: it measures a buffer's per-channel black point (the darkest value
 * present in each channel) and remaps every channel so the black point lands
 * on the target color while the white point stays at full scale.
 */

/** Parse a "#rrggbb" hex color into per-channel 0-255 values. */
export function hexToRgb(hex: string): [number, number, number] {
  const value = hex.startsWith("#") ? hex.slice(1) : hex;
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

/**
 * Remap a packed RGBA buffer in place so that its black point — the darkest
 * level present in each channel — is lifted to the target color, with the
 * white point staying at full scale (255).
 *
 * This is a per-channel levels adjustment: the image's [black, 255] range is
 * mapped linearly onto [target, 255]. An image whose black is pure black
 * becomes an image whose black is the target color, and every other level is
 * stretched proportionally, so highlights keep their full scale. The alpha
 * channel is passed through untouched.
 */
export function matchBlackPoint(
  data: Uint8Array,
  target: readonly [number, number, number],
): void {
  // Measure the per-channel black point: the darkest value present in each channel.
  const black: [number, number, number] = [255, 255, 255];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] < black[0]) black[0] = data[i];
    if (data[i + 1] < black[1]) black[1] = data[i + 1];
    if (data[i + 2] < black[2]) black[2] = data[i + 2];
  }

  // Per-channel lookup tables for out = t + (v - b) * (255 - t) / (255 - b),
  // which maps the measured black point b onto the target t and keeps the
  // white point at 255.
  const luts: Uint8Array[] = [];
  for (let c = 0; c < 3; c++) {
    const b = black[c];
    const t = target[c];
    const denom = 255 - b;
    const lut = new Uint8Array(256);
    for (let v = 0; v < 256; v++) {
      const out = denom === 0 ? t : t + ((v - b) * (255 - t)) / denom;
      lut[v] = out < 0 ? 0 : out > 255 ? 255 : Math.round(out);
    }
    luts.push(lut);
  }

  // Apply the tables in place, channel by channel.
  const [lutR, lutG, lutB] = luts;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = lutR[data[i]];
    data[i + 1] = lutG[data[i + 1]];
    data[i + 2] = lutB[data[i + 2]];
  }
}