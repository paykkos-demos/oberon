import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readGitStatus } from "../src/version-control/git-status";
import { watchFolder } from "../src/version-control/watch-folder";
import { createTempProject } from "./utils/temp-project";

describe("readGitStatus", () => {
  const countChanges = async (root: string) => (await readGitStatus(root)).changes;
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
    expect(await readGitStatus(plain)).toEqual({ branch: null, changes: 0 });
    expect(await countChanges(path.join(plain, "missing"))).toBe(0);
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
