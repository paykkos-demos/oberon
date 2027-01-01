import { afterAll, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseColor } from "@opentui/core";
import { loadPicture, pictureProblem, type Picture } from "../src/pictures/load-picture";
import { darkenedPart } from "../src/pictures/picture-image";
import { palette } from "../src/shared/theme";
import { bmpFile, colorAt, iconBitmap, icoFile, pngFile } from "./utils/picture-files";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "oberon-pictures-"));
const checker = [palette.checkerLight, palette.checkerDark].map((color) => [...parseColor(color).toInts()].slice(0, 3));

async function load(name: string, bytes: Uint8Array | string): Promise<Picture> {
  const file = path.join(folder, name);
  fs.writeFileSync(file, bytes);
  return loadPicture(file, typeof bytes === "string" ? bytes : null);
}
const problemOf = (loading: Promise<unknown>) => loading.then(() => null, pictureProblem);

function expectRedAndBlue({ image }: Picture): void {
  const [red, blue] = [colorAt(image, 0.2, 0.5), colorAt(image, 0.8, 0.5)];
  expect(red[0]).toBeGreaterThan(200);
  expect(red[2]).toBeLessThan(60);
  expect(blue[2]).toBeGreaterThan(200);
  expect(blue[0]).toBeLessThan(60);
}

/** Says in a JPEG file that the camera was held sideways. */
function turned(jpeg: Uint8Array): Uint8Array {
  const exif = Buffer.from("ffe1002245786966000049492a00080000000100120103000100000006000000000000000000".replace(/0{4}$/, ""), "hex");
  exif.writeUInt16BE(exif.length - 2, 2);
  return new Uint8Array(Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]));
}

describe("Loading pictures", () => {
  afterAll(() => fs.rmSync(folder, { recursive: true, force: true }));

  it("reads PNG, JPEG, WebP and BMP", async () => {
    const source = () => new Bun.Image(bmpFile(300, 200));
    const files = {
      PNG: await source().png().bytes(),
      JPEG: await source().jpeg().bytes(),
      WEBP: await source().webp().bytes(),
      BMP: bmpFile(300, 200),
    };
    for (const [format, bytes] of Object.entries(files)) {
      const picture = await load(`a.${format}`, bytes);
      expect(picture).toMatchObject({ width: 300, height: 200, format, fileSize: bytes.length });
      expectRedAndBlue(picture);
    }
  });

  it("reads a GIF", async () => {
    // One red pixel.
    const gif = Buffer.from("47494638396101000100800000ff00000000002c00000000010001000002024401003b", "hex");
    const picture = await load("a.gif", new Uint8Array(gif));
    expect(picture).toMatchObject({ width: 1, height: 1, format: "GIF" });
    expect(colorAt(picture.image, 0.5, 0.5)).toEqual([255, 0, 0]);
  });

  it("does not depend on the ending of the name", async () => {
    expect((await load("wrong.png", bmpFile(300, 200))).format).toBe("BMP");
  });

  it("turns photos the right way up", async () => {
    const jpeg = await new Bun.Image(bmpFile(300, 200)).jpeg().bytes();
    const picture = await load("turned.jpg", turned(jpeg));
    expect(picture).toMatchObject({ width: 200, height: 300 });
    expect(picture.image.height).toBeGreaterThan(picture.image.width);
    expect(colorAt(picture.image, 0.5, 0.2)[0]).toBeGreaterThan(200);
    expect(colorAt(picture.image, 0.5, 0.8)[2]).toBeGreaterThan(200);
  });

  it("makes huge pictures smaller, but tells their real size", async () => {
    const picture = await load("huge.png", await pngFile(5000, 100));
    expect(picture).toMatchObject({ width: 5000, height: 100 });
    expect(picture.image.width).toBe(3840);
  });

  it("keeps the edges of small pictures sharp", async () => {
    const { image } = await load("small.png", await pngFile(4, 4));
    expect(image.width).toBe(1024);
    expect([colorAt(image, 0.49, 0.5), colorAt(image, 0.51, 0.5)]).toEqual([[255, 0, 0], [0, 0, 255]]);
  });

  it("reads every kind of icon, and takes the largest one", async () => {
    for (const bits of [1, 4, 8, 24, 32] as const) {
      const file = icoFile([{ side: 16, data: new Uint8Array(4) }, { side: 32, data: iconBitmap(32, bits) }]);
      const picture = await load(`${bits}.ico`, file);
      expect(picture).toMatchObject({ width: 32, height: 32, format: "ICO" });
      expect(colorAt(picture.image, 0.5, 0.1)).toEqual([255, 0, 0]);
      expect(colorAt(picture.image, 0.5, 0.9)).toEqual([0, 0, 255]);
      expect(checker).toContainEqual(colorAt(picture.image, 0, 0.5));
    }
    const png = icoFile([{ side: 16, data: iconBitmap(16, 8) }, { side: 256, data: await pngFile(256, 256) }]);
    const picture = await load("png.ico", png);
    expect(picture).toMatchObject({ width: 256, height: 256, format: "ICO" });
    expectRedAndBlue(picture);
  });

  it("draws an SVG sharply, with squares behind its transparent parts", async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="12"><rect width="12" height="12" fill="#f00"/></svg>';
    const picture = await load("a.svg", svg);
    expect(picture).toMatchObject({ width: 24, height: 12, format: "SVG", fileSize: svg.length });
    expect(picture.image.width).toBe(2048);
    expect(colorAt(picture.image, 0.2, 0.5)).toEqual([255, 0, 0]);
    expect(checker).toContainEqual(colorAt(picture.image, 0.8, 0.5));
  });

  it("darkens a part", async () => {
    const { image } = await load("a.png", await pngFile(300, 200));
    const part = darkenedPart(image, { left: 0, top: 0, width: 100, height: 50 }, 0.75);
    expect([part.width, part.height]).toEqual([100, 50]);
    expect(colorAt(part, 0.5, 0.5)[0]).toBeWithin(185, 197);
  });

  it("says what is wrong", async () => {
    const unreadable = "This file is not a picture that Oberon can read.";
    expect(await problemOf(loadPicture(path.join(folder, "missing.png"), null))).toBe("This file no longer exists.");
    expect(await problemOf(load("text.png", new TextEncoder().encode("hello")))).toBe(unreadable);
    expect(await problemOf(load("empty.png", new Uint8Array()))).toBe(unreadable);
    expect(await problemOf(load("cut.ico", icoFile([{ side: 32, data: iconBitmap(32, 32).subarray(0, 90) }])))).toBe(unreadable);
    expect(await problemOf(load("empty.ico", icoFile([])))).toBe(unreadable);
    expect(await problemOf(load("bad.svg", "<svg"))).toBe(unreadable);
    expect(await problemOf(load("empty.svg", ""))).toBe(unreadable);
  });
});
