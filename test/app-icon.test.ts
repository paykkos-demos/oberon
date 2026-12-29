import { describe, expect, it } from "bun:test";
import { NativeImage } from "@opentui/core";
import { macIcon, windowsIcons } from "../scripts/icon";

function sizeOf(png: Uint8Array): number[] {
  const image = NativeImage.decode(png);
  const { width, height } = image;
  image.dispose();
  return [width, height];
}

describe("App icon", () => {
  it("is a valid Mac icon file with every size up to 1024", () => {
    const icon = Buffer.from(macIcon());
    expect(icon.toString("latin1", 0, 4)).toBe("icns");
    expect(icon.readUInt32BE(4)).toBe(icon.length);

    const sizes: number[] = [];
    for (let at = 8; at < icon.length; at += icon.readUInt32BE(at + 4)) {
      const [width, height] = sizeOf(icon.subarray(at + 8, at + icon.readUInt32BE(at + 4)));
      expect(width).toBe(height);
      sizes.push(width);
    }
    expect([...new Set(sizes)]).toEqual([32, 64, 128, 256, 512, 1024]);
  });

  it("has the size it claims in each Windows icon", () => {
    for (const { size, png } of windowsIcons()) expect(sizeOf(png)).toEqual([size, size]);
  });
});
