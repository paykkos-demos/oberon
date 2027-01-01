import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readGitStatus } from "../src/version-control/git-status";
import { watchFolder } from "../src/version-control/watch-folder";
import { fakeCommands } from "./utils/fake-commands";
import { createTempProject } from "./utils/temp-project";

describe("readGitStatus", () => {
  const countChanges = async (root: string) => (await readGitStatus(root)).fileCount;
  const branch = async (root: string) => (await readGitStatus(root)).branch;
  const gitIn = (root: string) => (...args: string[]) =>
    spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: root, encoding: "utf8" });

  it("counts new, changed and deleted files, but not ignored ones", async () => {
    const root = createTempProject();
    const git = gitIn(root);
    expect(await countChanges(root)).toBe(6);
    git("add", ".");
    git("commit", "-qm", "all");
    expect(await countChanges(root)).toBe(0);
    fs.writeFileSync(path.join(root, "b.ts"), "changed");
    fs.rmSync(path.join(root, "README.md"));
    fs.writeFileSync(path.join(root, "alpha/new.ts"), "");
    expect(await countChanges(root)).toBe(3);
  });

  it("sorts the files into staged and not staged", async () => {
    const root = createTempProject();
    const git = gitIn(root);
    git("add", ".");
    git("commit", "-qm", "all");
    fs.writeFileSync(path.join(root, "b.ts"), "staged");
    git("mv", "alpha/one.ts", "alpha/t w o é.ts");
    git("add", ".");
    fs.writeFileSync(path.join(root, "b.ts"), "changed again");
    fs.rmSync(path.join(root, "README.md"));
    fs.writeFileSync(path.join(root, "Zeta/new.ts"), "");
    const { staged, unstaged, fileCount } = await readGitStatus(root);
    expect(staged).toEqual([
      { path: "alpha/t w o é.ts", name: "t w o é.ts", folder: "alpha", kind: "renamed", from: "alpha/one.ts" },
      { path: "b.ts", name: "b.ts", folder: "", kind: "modified" },
    ]);
    expect(unstaged.map(({ path: file, kind }) => [file, kind])).toEqual([
      ["README.md", "deleted"],
      ["Zeta/new.ts", "untracked"],
      ["b.ts", "modified"],
    ]);
    expect(fileCount).toBe(4);
  });

  it("lists a merge conflict once, as not staged", async () => {
    const root = createTempProject();
    const git = gitIn(root);
    const commit = (text: string) => {
      fs.writeFileSync(path.join(root, "b.ts"), text);
      git("add", ".");
      git("commit", "-qm", text);
    };
    commit("base");
    git("checkout", "-qb", "other");
    commit("other");
    git("checkout", "-q", "-");
    commit("mine");
    git("merge", "other");
    const { staged, unstaged } = await readGitStatus(root);
    expect(staged).toEqual([]);
    expect(unstaged).toEqual([{ path: "b.ts", name: "b.ts", folder: "", kind: "conflict" }]);
  });

  it("names the branch, also before the first commit, or the commit without a branch", async () => {
    const root = createTempProject();
    const git = gitIn(root);
    git("checkout", "-qb", "feat/first");
    expect(await branch(root)).toBe("feat/first");
    git("add", ".");
    git("commit", "-qm", "all");
    git("checkout", "-q", "--detach");
    expect(await branch(root)).toBe(git("rev-parse", "HEAD").stdout.slice(0, 7));
  });

  it("is 0 outside a repository and for a missing folder", async () => {
    const plain = fs.mkdtempSync(path.join(os.tmpdir(), "oberon-plain-"));
    expect(await readGitStatus(plain)).toEqual({ branch: null, staged: [], unstaged: [], fileCount: 0, error: null });
    expect(await readGitStatus(path.join(plain, "missing"))).toMatchObject({ fileCount: 0, error: null });
  });

  it("gives the reason when git fails, and shortens a long one", async () => {
    const readWith = async (script: string) => {
      const commands = fakeCommands(["git"], script);
      try {
        return (await readGitStatus(os.tmpdir())).error;
      } finally {
        commands.restore();
      }
    };
    expect(await readWith("echo 'fatal: detected dubious ownership' >&2; exit 128")).toBe("fatal: detected dubious ownership");
    expect(await readWith("exit 1")).toBe("It gave no reason.");
    expect(await readWith("printf '%0400d' 0 >&2; exit 1")).toHaveLength(301);
    const originalPath = process.env.PATH;
    process.env.PATH = "/nowhere";
    const { error } = await readGitStatus(os.tmpdir());
    process.env.PATH = originalPath;
    expect(error).toBe("Git is not installed, or not in the PATH.");
  });
});

describe("watchFolder", () => {
  it.skipIf(process.platform === "linux")("reports changes at any depth until it is stopped", async () => {
    const root = createTempProject();
    await Bun.sleep(300);
    let changes = 0;
    const stop = watchFolder(root, () => changes++);
    await Bun.sleep(300);
    changes = 0;
    fs.writeFileSync(path.join(root, "alpha/inner/new.ts"), "");
    for (let i = 0; i < 40 && changes === 0; i++) await Bun.sleep(25);
    expect(changes).toBeGreaterThan(0);
    stop();
    await Bun.sleep(200);
    changes = 0;
    fs.writeFileSync(path.join(root, "alpha/inner/other.ts"), "");
    await Bun.sleep(300);
    expect(changes).toBe(0);
  });

  it("ignores a missing folder", () => {
    expect(() => watchFolder("/missing/folder", () => {})()).not.toThrow();
  });
});
