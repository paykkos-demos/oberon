import { afterAll, beforeEach, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { changeStarts, movedRow, parseDiff, type FileDiff } from "../src/changes/file-diff";
import { readDiff } from "../src/changes/read-diff";
import { readGitStatus } from "../src/version-control/git-status";
import { createTempProject } from "./utils/temp-project";

const SIGNS = { same: " ", added: "+", removed: "-" };
const shown = ({ lines, note }: FileDiff) => (lines.length > 0 ? lines.map(({ kind, text }) => SIGNS[kind] + text) : note);

describe("Reading the changes of a file", () => {
  const projects: string[] = [];
  let project: string;
  const git = (...args: string[]) =>
    spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: project });
  const write = (name: string, text: string | Buffer) => fs.writeFileSync(path.join(project, name), text);
  const read = async (file: string, group: "staged" | "unstaged" = "unstaged", folder = project) => {
    const status = await readGitStatus(folder);
    const change = status[group].find((each) => each.path === file);
    expect(change).toBeDefined();
    return readDiff(folder, change!, group);
  };

  beforeEach(() => {
    project = createTempProject();
    projects.push(project);
    write("text.txt", "one\ntwo\nthree\nfour\n");
    write("win.txt", "one\r\ntwo\r\n");
    write("photo.png", Buffer.from([0, 1, 2]));
    write("data.bin", Buffer.from([0, 1, 2]));
    git("add", ".");
    git("commit", "-qm", "all");
  });
  afterAll(() => {
    for (const each of projects) fs.rmSync(each, { recursive: true, force: true });
  });

  it("gives the whole file, with both numbers of each line", async () => {
    write("text.txt", "one\n2\nthree\nfour\n\n");
    const diff = await read("text.txt");
    expect(shown(diff)).toEqual([" one", "-two", "+2", " three", " four", "+"]);
    expect(diff.lines.map(({ before, after }) => [before, after])).toEqual([[1, 1], [2, undefined], [undefined, 2], [3, 3], [4, 4], [undefined, 5]]);
    expect(changeStarts(diff)).toEqual([1, 5]);
  });

  it("tells staged changes from later ones", async () => {
    write("text.txt", "one\n2\nthree\nfour\n");
    git("add", ".");
    write("text.txt", "one\n2\n3\nfour\n");
    expect(shown(await read("text.txt", "staged"))).toEqual([" one", "-two", "+2", " three", " four"]);
    expect(shown(await read("text.txt"))).toEqual([" one", " 2", "-three", "+3", " four"]);
  });

  it("reads new, deleted, renamed and conflicting files", async () => {
    write("-new [a]*.txt", "a\nb");
    expect(shown(await read("-new [a]*.txt"))).toEqual(["+a", "+b"]);
    fs.rmSync(path.join(project, "win.txt"));
    expect(shown(await read("win.txt"))).toEqual(["-one", "-two"]);
    git("mv", "text.txt", "größe.txt");
    write("größe.txt", "one\ntwo\nthree\nFOUR\n");
    git("add", ".");
    const renamed = await read("größe.txt", "staged");
    expect(renamed.from).toBe("text.txt");
    expect(shown(renamed)).toEqual([" one", " two", " three", "-four", "+FOUR"]);

    git("commit", "-qm", "renamed");
    git("switch", "-qc", "other");
    write("b.ts", "other\n");
    git("commit", "-qam", "other");
    git("switch", "-q", "-");
    write("b.ts", "mine\n");
    git("commit", "-qam", "mine");
    git("merge", "other");
    expect(shown(await read("b.ts"))).toEqual(["+<<<<<<< HEAD", " mine", "+=======", "+other", "+>>>>>>> other"]);
  });

  it("finds files from a folder inside of the repository", async () => {
    write("alpha/one.ts", "changed\n");
    write("alpha/new.ts", "new\n");
    write("top.ts", "top\n");
    const folder = path.join(project, "alpha");
    expect(shown(await read("alpha/one.ts", "unstaged", folder))).toEqual(["-const one = 1;", "+changed"]);
    expect(shown(await read("alpha/new.ts", "unstaged", folder))).toEqual(["+new"]);
    expect(shown(await read("top.ts", "unstaged", folder))).toEqual(["+top"]);
  });

  it("says why there is no text", async () => {
    write("photo.png", Buffer.from([0, 3]));
    write("data.bin", Buffer.from([0, 3]));
    write("empty.txt", "");
    fs.mkdirSync(path.join(project, "inner"));
    spawnSync("git", ["init", "-q"], { cwd: path.join(project, "inner") });
    write("inner/a.txt", "a");
    expect(shown(await read("photo.png"))).toBe("Pictures have no text to compare.");
    expect(shown(await read("data.bin"))).toBe("This file is not text, so its changes cannot be shown.");
    expect(shown(await read("empty.txt"))).toBe("This file is new and empty.");
    expect(shown(await read("inner/"))).toBe("This folder is a git repository of its own.");
    git("mv", "b.ts", "c.ts");
    expect(shown(await read("c.ts", "staged"))).toBe("Only the path is different, not the text.");
    if (process.platform === "win32") return;
    fs.chmodSync(path.join(project, "text.txt"), 0o755);
    expect(shown(await read("text.txt"))).toBe("Only the permissions have changed.");
  });

  it("does not depend on the settings of the user", async () => {
    for (const [name, value] of [["color.ui", "always"], ["diff.external", "false"], ["diff.noprefix", "true"], ["diff.suppressBlankEmpty", "true"], ["diff.relative", "true"]]) {
      git("config", name, value);
    }
    write("text.txt", "one\n\ntwo\nthree\nfour\n");
    git("add", ".");
    write("text.txt", "one\n\n2\nthree\nfour\n");
    expect(shown(await read("text.txt", "unstaged", path.join(project, "alpha")))).toEqual([" one", " ", "-two", "+2", " three", " four"]);
  });

  it("does not take text for a header", () => {
    const diff = parseDiff("diff --git a/a b/a\n--- a/a\n+++ b/a\n@@ -1,2 +1,2 @@\n--- a/x\n+++ b/x\n @@ -1 +1 @@\n\\ No newline at end of file\n");
    expect(shown(diff)).toEqual(["--- a/x", "+++ b/x", " @@ -1 +1 @@"]);
  });

  it("finds a row again after the file has changed", () => {
    const rows = (signs: string) => parseDiff(`@@ -1 +1 @@\n${[...signs].map((sign) => `${sign}x\n`).join("")}`).lines;
    expect(movedRow(rows("   + "), rows("++   + "), 3)).toBe(5);
    expect(movedRow(rows("   "), rows("+-++  "), 1)).toBe(4);
    expect(movedRow(rows("+++"), rows("++++"), 2)).toBe(2);
  });
});
