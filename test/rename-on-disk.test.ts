import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { nameProblem } from "../src/file-tree/item-name";
import { renameOnDisk } from "../src/file-tree/rename-on-disk";

describe("names", () => {
  it("rejects what no system allows", () => {
    for (const platform of ["darwin", "linux", "win32"] as const) {
      for (const name of ["", "  ", ".", "..", "a/b", "/", "a\0"]) expect([name, nameProblem(name, platform)]).not.toEqual([name, null]);
      for (const name of ["a.ts", ".env", "a b", "ö 👩‍👩‍👧", "console", "com10.txt"]) expect([name, nameProblem(name, platform)]).toEqual([name, null]);
    }
  });

  it("knows the rules of Windows, and does not apply them elsewhere", () => {
    for (const name of ["a\\b", "a:b", "a?", 'a"', "a\x01", "a.", "a ", "NUL", "con.txt", "Com1", "lpt9.tar.gz"]) {
      expect([name, nameProblem(name, "win32")]).not.toEqual([name, null]);
      expect([name, nameProblem(name, "linux")]).toEqual([name, null]);
    }
  });
});

describe("renaming on disk", () => {
  let dir: string;
  const at = (name: string) => path.join(dir, name);
  const rename = (from: string, to: string) => renameOnDisk(at(from), at(to));
  const names = () => fs.readdirSync(dir).sort();

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "oberon-rename-"));
    fs.writeFileSync(at("a.txt"), "a");
    fs.writeFileSync(at("b.txt"), "b");
    fs.mkdirSync(at("folder"));
    fs.mkdirSync(at("empty"));
    fs.writeFileSync(at("folder/inside.txt"), "inside");
  });
  afterEach(() => {
    fs.chmodSync(dir, 0o700);
    fs.rmSync(dir, { recursive: true });
  });

  it("renames files and folders", () => {
    expect(rename("a.txt", "new name.md")).toBeNull();
    expect(rename("folder", "other")).toBeNull();
    expect(names()).toEqual(["b.txt", "empty", "new name.md", "other"]);
    expect(fs.readFileSync(at("other/inside.txt"), "utf8")).toBe("inside");
  });

  it("never replaces another item, not even an empty folder or a broken link", () => {
    fs.symlinkSync(at("nowhere"), at("link"));
    for (const [from, to] of [["a.txt", "b.txt"], ["a.txt", "folder"], ["folder", "empty"], ["folder", "a.txt"], ["a.txt", "link"]]) {
      expect(rename(from, to)).toContain("already exists");
    }
    expect(names()).toEqual(["a.txt", "b.txt", "empty", "folder", "link"]);
    expect(fs.readFileSync(at("b.txt"), "utf8")).toBe("b");
  });

  it("changes only the case of a name", () => {
    expect(rename("a.txt", "A.txt")).toBeNull();
    expect(rename("folder", "Folder")).toBeNull();
    expect(names()).toEqual(["A.txt", "Folder", "b.txt", "empty"]);
    // Where case does not count, this is the name of the other file.
    if (fs.existsSync(at("B.TXT"))) expect(rename("A.txt", "B.TXT")).toContain("already exists");
    expect(fs.readFileSync(at("b.txt"), "utf8")).toBe("b");
  });

  it("does not take a hard link for the item itself", () => {
    fs.linkSync(at("a.txt"), at("c.txt"));
    expect(rename("a.txt", "c.txt")).toContain("already exists");
    if (fs.existsSync(at("C.TXT"))) expect(rename("a.txt", "C.txt")).toContain("already exists");
    expect(names()).toContain("a.txt");
  });

  it("says why it failed", () => {
    expect(rename("gone", "x")).toContain("no longer exists");
    expect(rename("a.txt", "x".repeat(300))).toContain("too long");
    // Root may do everything, and Windows has no such permission.
    if (process.platform === "win32" || process.getuid?.() === 0) return;
    fs.chmodSync(dir, 0o500);
    expect(rename("a.txt", "x")).toContain("no permission");
  });
});
