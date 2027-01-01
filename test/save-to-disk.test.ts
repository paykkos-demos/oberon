import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readTab } from "../src/editor/editor-tab";
import { saveToDisk } from "../src/editor/save-to-disk";

const isWindows = process.platform === "win32";

describe("saveToDisk", () => {
  let folder: string;
  const at = (name: string) => path.join(folder, name);
  const create = (name: string, content: string | Buffer) => {
    fs.writeFileSync(at(name), content);
    return readTab(at(name)).disk!;
  };
  const read = (name: string) => fs.readFileSync(at(name), "utf8");

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "oberon-save-"));
  });
  afterEach(() => fs.rmSync(folder, { recursive: true }));

  it("writes longer and shorter texts, and knows its own version afterwards", () => {
    let disk = create("a.txt", "one\r\ntwo\r\n");
    for (const text of ["one\ntwo\nthree\n", "1\n", "", "again"]) {
      const result = saveToDisk(at("a.txt"), text, disk);
      if (typeof result === "string" || "failure" in result) throw new Error("not saved");
      expect(read("a.txt")).toBe(text.replaceAll("\n", "\r\n"));
      expect(result.disk.text).toBe(text);
      disk = result.disk;
    }
  });

  it("does not replace what another program wrote, unless it is told to", () => {
    const disk = create("a.txt", "old");
    fs.writeFileSync(at("a.txt"), "theirs");
    expect(saveToDisk(at("a.txt"), "mine", disk)).toBe("conflict");
    expect(read("a.txt")).toBe("theirs");
    expect(saveToDisk(at("a.txt"), "mine", disk, true)).toHaveProperty("disk");
    expect(read("a.txt")).toBe("mine");
  });

  it("is no conflict if the other program wrote the same text", () => {
    const disk = create("a.txt", "old");
    fs.writeFileSync(at("a.txt"), "same");
    expect(saveToDisk(at("a.txt"), "same", disk)).toHaveProperty("disk");
  });

  it("creates a file that is gone, but not over one that came since", () => {
    const disk = create("a.txt", "old");
    fs.rmSync(at("a.txt"));
    expect(saveToDisk(at("a.txt"), "new", disk)).toHaveProperty("disk");
    expect(read("a.txt")).toBe("new");
    expect(saveToDisk(at("a.txt"), "other", null)).toBe("conflict");
    expect(saveToDisk(at("gone/a.txt"), "x", null)).toEqual({ failure: "The folder of this file no longer exists." });
  });

  it.skipIf(isWindows)("keeps permissions, links and the file itself", () => {
    const disk = create("run.sh", "old");
    fs.chmodSync(at("run.sh"), 0o751);
    fs.symlinkSync(at("run.sh"), at("link"));
    fs.linkSync(at("run.sh"), at("hard"));
    const before = fs.statSync(at("run.sh"));
    expect(saveToDisk(at("link"), "new", disk)).toHaveProperty("disk");
    const after = fs.statSync(at("run.sh"));
    expect([after.mode, after.ino]).toEqual([before.mode, before.ino]);
    expect(fs.lstatSync(at("link")).isSymbolicLink()).toBe(true);
    expect(read("hard")).toBe("new");
  });

  it.skipIf(isWindows || process.getuid?.() === 0)("says so if the file is write-protected, and leaves it alone", () => {
    const disk = create("a.txt", "old");
    fs.chmodSync(at("a.txt"), 0o444);
    expect(saveToDisk(at("a.txt"), "new", disk, true)).toEqual({ failure: "Oberon has no permission to change this file." });
    expect(read("a.txt")).toBe("old");
  });

  it("puts the old content back if the disk gets full halfway", () => {
    const disk = create("a.txt", "old content");
    const writeSync = fs.writeSync;
    let calls = 0;
    const spy = spyOn(fs, "writeSync").mockImplementation(((fd: number, bytes: Buffer, offset: number, length: number, at: number) => {
      calls++;
      if (calls === 1) return writeSync(fd, bytes, offset, 4, at);
      if (calls === 2) throw Object.assign(new Error("full"), { code: "ENOSPC" });
      return writeSync(fd, bytes, offset, length, at);
    }) as typeof fs.writeSync);
    try {
      expect(saveToDisk(at("a.txt"), "a much longer new content", disk)).toEqual({ failure: "This disk is full." });
    } finally {
      spy.mockRestore();
    }
    expect(read("a.txt")).toBe("old content");
  });
});
