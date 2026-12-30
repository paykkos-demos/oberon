import { afterAll, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { isExcluded } from "../src/file-tree/excluded-paths";
import { useTreeStore } from "../src/file-tree/tree-store";
import { matchGlob } from "../src/file-tree/glob";
import { createTempProject } from "./utils/temp-project";

describe("tree store", () => {
  const root = createTempProject();
  const store = () => useTreeStore.getState();
  /** The rows below the root folder. */
  const rows = () => store().entries.slice(1).map(({ name, depth }) => `${"  ".repeat(depth - 1)}${name}`);

  beforeEach(() => store().openFolder(root));
  afterAll(() => store().openFolder(process.cwd()));

  it("starts with the root folder, which is open and can be closed", () => {
    expect(store().entries[0]).toEqual({ name: path.basename(root), path: root, isDirectory: true, depth: 0, ignored: false });
    expect(rows()).toContain("b.ts");
    store().toggle(root);
    expect(store().entries).toHaveLength(1);
    expect(store().showFile(path.join(root, "alpha/one.ts"), true)).toBe(true);
    expect(rows()).toContain("  one.ts");
    store().showFile(null, false);
    expect(store().entries).toHaveLength(1);
  });

  it("lists folders first, without regard to case, and hides .git", () => {
    expect(store().root).toBe(root);
    expect(rows()).toEqual(["alpha", "Zeta", ".gitignore", "b.ts", "ignored.log", "README.md"]);
  });

  it("marks the files git ignores", () => {
    expect(store().entries.filter(({ ignored }) => ignored).map(({ name }) => name)).toEqual(["ignored.log"]);
  });

  it("shows nested folders while every parent is open", () => {
    store().toggle(path.join(root, "alpha"));
    store().toggle(path.join(root, "alpha/inner"));
    expect(rows().slice(0, 5)).toEqual(["alpha", "  inner", "    deep.ts", "  one.ts", "Zeta"]);
    store().toggle(path.join(root, "alpha"));
    expect(rows().slice(0, 2)).toEqual(["alpha", "Zeta"]);
    expect(store().openPaths.has(path.join(root, "alpha/inner"))).toBe(true);
  });

  it("opens the folders above a file, and nothing for a file it cannot show", () => {
    expect(store().showFile(path.join(root, "alpha/inner/deep.ts"), false)).toBe(true);
    expect(rows().slice(0, 5)).toEqual(["alpha", "  inner", "    deep.ts", "  one.ts", "Zeta"]);
    const before = store().entries;
    for (const file of ["alpha/missing.ts", "missing/a.ts", ".git/HEAD", "../outside.ts", "Zeta/missing.txt"]) {
      expect(store().showFile(path.join(root, file), false)).toBe(false);
    }
    expect(store().showFile("/elsewhere/lib.d.ts", false)).toBe(false);
    expect(store().entries).toBe(before);
  });

  it("picks up a new file on disk", async () => {
    const file = path.join(root, "new.txt");
    await Bun.sleep(100);
    fs.writeFileSync(file, "");
    for (let i = 0; i < 40 && !rows().includes("new.txt"); i++) await Bun.sleep(50);
    expect(rows()).toContain("new.txt");
    fs.rmSync(file);
  });

  it("drops an open folder that is deleted on disk", async () => {
    const folder = path.join(root, "gone");
    fs.mkdirSync(folder);
    fs.writeFileSync(path.join(folder, "inside.txt"), "");
    store().openFolder(root);
    store().toggle(folder);
    expect(rows()).toContain("  inside.txt");
    await Bun.sleep(100);
    fs.rmSync(folder, { recursive: true });
    for (let i = 0; i < 40 && rows().includes("gone"); i++) await Bun.sleep(50);
    expect(rows()).not.toContain("gone");
    expect(rows()).not.toContain("  inside.txt");
  });

  it("shows a folder that cannot be read as empty", () => {
    store().openFolder(path.join(root, "missing"));
    expect(store().entries.map(({ name }) => name)).toEqual(["missing"]);
    store().toggle(path.join(root, "missing/deeper"));
    expect(rows()).toEqual([]);
  });
});

describe("hidden paths", () => {
  it("hides version control folders at any depth", () => {
    expect([".git", "a/b/.svn", ".hg"].every(isExcluded)).toBe(true);
    expect([".gitignore", "git", "a/.github"].some(isExcluded)).toBe(false);
  });

  it("matches glob patterns", () => {
    const cases: Array<[pattern: string, path: string, matches: boolean]> = [
      ["**/*.ts", "a/b/c.ts", true],
      ["**/*.ts", "c.ts", true],
      ["*.ts", "a/c.ts", false],
      ["a/**", "a/b/c", true],
      ["file?.txt", "file1.txt", true],
      ["file[0-9].txt", "filex.txt", false],
      ["file[!0-9].txt", "filex.txt", true],
      ["*.{js,{ts,tsx}}", "a.tsx", true],
      ["*.{js,ts}", "a.css", false],
      ["a.b", "axb", false],
      ["a[b", "a[b", true],
      ["a{b", "a{b", true],
    ];
    for (const [pattern, target, matches] of cases) {
      expect([pattern, target, matchGlob(pattern, target)]).toEqual([pattern, target, matches]);
    }
  });
});
