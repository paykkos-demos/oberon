import { NativeImage } from "@opentui/core";

const RED = [255, 0, 0, 255];
const BLUE = [0, 0, 255, 255];

/** A PNG file: its left half is red and its right half blue. */
export function pngFile(width: number, height: number): Promise<Uint8Array> {
  return new Bun.Image(bmpFile(width, height)).png().bytes();
}

/** The same picture as a BMP file with 24 bits per pixel. */
export function bmpFile(width: number, height: number): Uint8Array {
  const rowSize = Math.ceil((width * 3) / 4) * 4;
  const file = Buffer.alloc(54 + rowSize * height);
  file.write("BM");
  file.writeUInt32LE(file.length, 2);
  file.writeUInt32LE(54, 10);
  bitmapHeader(width, height, 24).copy(file, 14);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = x < width / 2 ? RED : BLUE;
      file.set([b, g, r], 54 + y * rowSize + x * 3);
    }
  }
  return new Uint8Array(file);
}

function bitmapHeader(width: number, height: number, bits: number): Buffer {
  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0);
  header.writeInt32LE(width, 4);
  header.writeInt32LE(height, 8);
  header.writeUInt16LE(1, 12);
  header.writeUInt16LE(bits, 14);
  return header;
}

/** An ICO file with these pictures, each with its side and its data. */
export function icoFile(pictures: { side: number; data: Uint8Array }[]): Uint8Array {
  const head = Buffer.alloc(6 + 16 * pictures.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(pictures.length, 4);
  let start = head.length;
  pictures.forEach(({ side, data }, i) => {
    const at = 6 + 16 * i;
    head.writeUInt8(side % 256, at);
    head.writeUInt8(side % 256, at + 1);
    head.writeUInt32LE(data.length, at + 8);
    head.writeUInt32LE(start, at + 12);
    start += data.length;
  });
  return new Uint8Array(Buffer.concat([head, ...pictures.map(({ data }) => data)]));
}

/** The bitmap of an icon: red on top and blue below, and its first column hidden by the mask. */
export function iconBitmap(side: number, bits: 1 | 4 | 8 | 24 | 32): Uint8Array {
  const rowSize = Math.ceil((side * bits) / 32) * 4;
  const maskRowSize = Math.ceil(side / 32) * 4;
  const palette = bits <= 8 ? Buffer.alloc(4 * 2 ** bits) : Buffer.alloc(0);
  if (bits <= 8) palette.set([0, 0, 255, 0, 255, 0, 0, 0]);
  const pixels = Buffer.alloc(rowSize * side);
  const mask = Buffer.alloc(maskRowSize * side);
  for (let y = 0; y < side; y++) {
    // The rows start at the bottom.
    const isBlue = y < side / 2;
    mask[y * maskRowSize] = 0x80;
    for (let x = 0; x < side; x++) {
      const bit = x * bits;
      if (bits > 8) pixels.set(isBlue ? [255, 0, 0] : [0, 0, 255], y * rowSize + bit / 8);
      else if (isBlue) pixels[y * rowSize + (bit >> 3)] |= 1 << (8 - bits - (bit % 8));
      if (bits === 32) pixels[y * rowSize + bit / 8 + 3] = x === 0 ? 0 : 255;
    }
  }
  return new Uint8Array(Buffer.concat([bitmapHeader(side, side * 2, bits), palette, pixels, mask]));
}

/** The red, green and blue of a pixel. Both places go from 0 to 1. */
export function colorAt(image: NativeImage, x: number, y: number): number[] {
  const { data, stride } = image.raw();
  const at = Math.floor(y * (image.height - 1)) * stride + Math.floor(x * (image.width - 1)) * 4;
  return [...data.slice(at, at + 3)];
}
