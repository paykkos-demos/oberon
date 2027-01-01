import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createOnDisk } from "../src/file-tree/create-on-disk";

describe("creating on disk", () => {
  let dir: string;
  const at = (name: string) => path.join(dir, name);
  const names = () => fs.readdirSync(dir).sort();

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "oberon-create-"));
    fs.writeFileSync(at("a.txt"), "a");
    fs.mkdirSync(at("folder"));
    fs.writeFileSync(at("folder/inside.txt"), "inside");
  });
  afterEach(() => {
    fs.chmodSync(dir, 0o700);
    fs.rmSync(dir, { recursive: true });
  });

  it("creates empty files and folders", () => {
    expect(createOnDisk(at("new name.md"), false)).toBeNull();
    expect(createOnDisk(at("other"), true)).toBeNull();
    expect(fs.readFileSync(at("new name.md"), "utf8")).toBe("");
    expect(fs.readdirSync(at("other"))).toEqual([]);
    expect(names()).toEqual(["a.txt", "folder", "new name.md", "other"]);
  });

  it("never replaces another item, not even a broken link", () => {
    fs.symlinkSync(at("nowhere"), at("link"));
    for (const name of ["a.txt", "folder", "link"]) {
      for (const isDirectory of [true, false]) expect(createOnDisk(at(name), isDirectory)).toContain("already exists");
    }
    // Where case does not count, this is the name of the other file.
    if (fs.existsSync(at("A.TXT"))) expect(createOnDisk(at("A.TXT"), false)).toContain("already exists");
    expect(names()).toEqual(["a.txt", "folder", "link"]);
    expect(fs.readFileSync(at("a.txt"), "utf8")).toBe("a");
    expect(fs.readdirSync(at("folder"))).toEqual(["inside.txt"]);
  });

  it("says why it failed, and creates no folders above the item", () => {
    for (const isDirectory of [true, false]) {
      expect(createOnDisk(at("gone/x"), isDirectory)).toContain("no longer exists");
      expect(createOnDisk(at("x".repeat(300)), isDirectory)).toContain("too long");
    }
    expect(names()).toEqual(["a.txt", "folder"]);
    // Root may do everything, and Windows has no such permission.
    if (process.platform === "win32" || process.getuid?.() === 0) return;
    fs.chmodSync(dir, 0o500);
    for (const isDirectory of [true, false]) expect(createOnDisk(at("x"), isDirectory)).toContain("no permission");
  });
});
