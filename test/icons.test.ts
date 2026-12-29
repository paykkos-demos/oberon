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

  it("knows files by name in any case", () => {
    expect(["Dockerfile", "Makefile", "LICENSE", "README"].map(iconNameForFile)).toEqual([
      "docker",
      "makefile",
      "license",
      "markdown",
    ]);
  });

  it("knows Kotlin and Perl by their real extensions", () => {
    expect(["a.kt", "b.kts", "c.pl"].map(iconNameForFile)).toEqual(["kotlin", "kotlin", "perl"]);
  });

  it("uses the default for names that exist on every object", () => {
    expect(["constructor", "a.constructor", "toString"].map(iconNameForFile)).toEqual(["default", "default", "default"]);
  });

  it("has an image for every icon it can pick", () => {
    const extensions = "ts tsx js css scss less json yaml toml xml csv md html vue svelte py rb go rs java c cpp cs php swift kt dart lua pl sh ps1 sql png svg mp3 mp4 pdf zip git lock log env tex graphql proto tf";
    const names = [
      ...extensions.split(" ").map((extension) => `file.${extension}`),
      ..."package.json yarn.lock tsconfig.json .gitignore .gitattributes .editorconfig dockerfile license readme makefile docker-compose.yml other".split(" "),
    ];
    expect(names.filter((name) => iconSourceForFile(name) === undefined)).toEqual([]);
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
