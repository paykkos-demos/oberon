import { describe, expect, it } from "bun:test";
import { bumpRepaint } from "../src/shared/repaint-store";
import { iconNameForFile, iconSourceForDirectory, iconSourceForFile } from "../src/icons";
import { hexToRgb, matchBlackPoint } from "../src/welcome/image-levels";

describe("icons", () => {
  it("picks an icon by name, then by extension, then the default", () => {
    expect(["/a/package.json", "/a/b.json", "/a/B.TSX", "/a/.gitignore", "/a/x.nope"].map(iconNameForFile)).toEqual([
      "npm",
      "json",
      "react",
      "git_ignore",
      "default",
    ]);
  });

  it("renders PNG files and reuses them until the next repaint", () => {
    const first = iconSourceForFile("/a/b.ts", 32, "#112233")!;
    expect([...first.slice(1, 4)]).toEqual([..."PNG"].map((char) => char.charCodeAt(0)));
    expect(iconSourceForFile("/other/c.ts", 32, "#112233")).toBe(first);
    expect(iconSourceForDirectory(32, "#112233")).toBeDefined();
    bumpRepaint();
    const second = iconSourceForFile("/a/b.ts", 32, "#112233")!;
    expect(second).not.toBe(first);
    expect(second).toEqual(first);
  });
});

describe("image levels", () => {
  it("moves the darkest value to the target and keeps white", () => {
    const pixels = new Uint8Array([10, 20, 30, 255, 255, 255, 255, 255]);
    matchBlackPoint(pixels, hexToRgb("#1a1b26"));
    expect([...pixels]).toEqual([0x1a, 0x1b, 0x26, 255, 255, 255, 255, 255]);
  });
});
