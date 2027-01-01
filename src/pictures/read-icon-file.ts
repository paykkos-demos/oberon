/** What an ICO or CUR file holds: a whole PNG file, or pixels with red, green, blue and alpha. */
export type IconContent = { png: Uint8Array } | { pixels: Uint8Array; width: number; height: number };

const ENTRY_SIZE = 16;
const MAX_SIDE = 1024;
const PNG_START = 0x89504e47;

/** The bitmap has no file header. Its rows start at the bottom, and a mask with one bit per pixel follows them. */
function readBitmap(data: DataView): IconContent {
  const headerSize = data.getUint32(0, true);
  const width = data.getInt32(4, true);
  // The mask counts too.
  const height = data.getInt32(8, true) / 2;
  const bits = data.getUint16(14, true);
  const isValid = [width, height].every((side) => Number.isInteger(side) && side > 0 && side <= MAX_SIDE);
  if (!isValid || ![1, 4, 8, 24, 32].includes(bits)) throw new Error("unknown bitmap");

  const colorCount = bits > 8 ? 0 : data.getUint32(32, true) || 2 ** bits;
  const start = headerSize + colorCount * 4;
  const rowSize = Math.ceil((width * bits) / 32) * 4;
  const maskStart = start + rowSize * height;
  const maskRowSize = Math.ceil(width / 32) * 4;
  const pixels = new Uint8Array(width * height * 4);
  let hasAlpha = false;

  for (let y = 0; y < height; y++) {
    const row = start + (height - 1 - y) * rowSize;
    for (let x = 0; x < width; x++) {
      let color = row + (x * bits) / 8;
      if (bits <= 8) {
        const byte = data.getUint8(row + Math.floor((x * bits) / 8));
        const index = (byte >> (8 - bits - ((x * bits) % 8))) & (2 ** bits - 1);
        color = headerSize + index * 4;
      }
      const to = (y * width + x) * 4;
      pixels[to] = data.getUint8(color + 2);
      pixels[to + 1] = data.getUint8(color + 1);
      pixels[to + 2] = data.getUint8(color);
      if (bits === 32) pixels[to + 3] = data.getUint8(color + 3);
      hasAlpha ||= pixels[to + 3] > 0;
    }
  }
  if (hasAlpha) return { pixels, width, height };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = maskStart + (height - 1 - y) * maskRowSize + (x >> 3);
      // Some files end without their mask.
      const isHidden = at < data.byteLength && ((data.getUint8(at) >> (7 - (x % 8))) & 1) === 1;
      pixels[(y * width + x) * 4 + 3] = isHidden ? 0 : 255;
    }
  }
  return { pixels, width, height };
}

/** The largest picture in an ICO or CUR file. Returns null for other files, and throws if the file is damaged. */
export function readIconFile(bytes: Uint8Array): IconContent | null {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (data.byteLength < 6 || data.getUint16(0, true) !== 0 || ![1, 2].includes(data.getUint16(2, true))) return null;
  const entries = Array.from({ length: data.getUint16(4, true) }, (_, i) => {
    const at = 6 + i * ENTRY_SIZE;
    return {
      // 0 means 256.
      area: (data.getUint8(at) || 256) * (data.getUint8(at + 1) || 256),
      size: data.getUint32(at + 8, true),
      start: data.getUint32(at + 12, true),
    };
  });
  if (entries.length === 0) throw new Error("no picture inside");
  // The best colors usually take the most space.
  const { start, size } = entries.reduce((best, each) =>
    each.area > best.area || (each.area === best.area && each.size > best.size) ? each : best,
  );
  const content = bytes.subarray(start, start + size);
  const view = new DataView(content.buffer, content.byteOffset, content.byteLength);
  return view.getUint32(0) === PNG_START ? { png: content } : readBitmap(view);
}
