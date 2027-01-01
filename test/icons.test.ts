import { describe, expect, it } from "bun:test";
import { NativeImage } from "@opentui/core";
import { bumpRepaint } from "../src/shared/repaint-store";
import { iconNameForFile, iconPng, iconSourceForDirectory, iconSourceForFile } from "../src/icons";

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

  it("gives the picture the asked shape, whatever shape the SVG has", async () => {
    for (const name of ["a.ts", "a.lock", "a.vue", "other"]) {
      const image = await NativeImage.load(iconPng(iconNameForFile(name), 60, { aspect: 1.2 })!);
      expect([name, image.width, image.height]).toEqual([name, 72, 60]);
      image.dispose();
    }
  });

  it("draws a white line around file icons, but not around folders", async () => {
    /** The number of light pixels in an icon on black. The line is smoothed, so few are fully white. */
    const lightPixels = async (png: Uint8Array) => {
      const image = await NativeImage.load(png);
      const { data } = image.raw();
      image.dispose();
      let count = 0;
      for (let i = 0; i < data.length; i += 4) if (Math.min(data[i], data[i + 1], data[i + 2]) > 100) count++;
      return count;
    };
    // The icons of a database and a lock are black.
    for (const name of ["a.sql", "a.lock"]) {
      expect(await lightPixels(iconPng(iconNameForFile(name), 32, { background: "#000000" })!)).toBe(0);
      expect(await lightPixels(iconSourceForFile(name, 32, "#000000")!)).toBeGreaterThan(20);
    }
    const plainFolder = iconPng("folder", 32, { background: "#000000", scale: 0.9 })!;
    expect(iconSourceForDirectory(32, "#000000")).toEqual(plainFolder);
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
