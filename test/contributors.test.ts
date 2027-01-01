import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { contributorRows } from "../src/file-tree/ContributorsSection";
import { readContributors } from "../src/version-control/read-contributors";
import { createTempProject } from "./utils/temp-project";

describe("Contributors", () => {
  let project: string;
  const at = (name: string) => path.join(project, name);
  const git = (...args: string[]) => spawnSync("git", args, { cwd: project });
  const commit = (name: string, day: number) => {
    git("add", "-A");
    const date = `2026-03-0${day}T12:00:00Z`;
    spawnSync("git", ["-c", `user.name=${name}`, "-c", `user.email=${day}@example.com`, "commit", "-qm", "x"], {
      cwd: project,
      env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date },
    });
  };
  const read = (file: string, isDirectory = false) => readContributors(file, isDirectory, new AbortController().signal);
  const summary = async (file: string, isDirectory = false) => {
    const result = await read(file, isDirectory);
    return "people" in result
      ? result.people.map(({ name, commits, lastCommit }) => [name, commits, lastCommit.toISOString().slice(0, 10)])
      : result.problem;
  };

  beforeEach(() => {
    project = createTempProject();
  });
  afterEach(() => fs.rmSync(project, { recursive: true }));

  it("counts the commits of a file, also before it was renamed, and of a folder", async () => {
    commit("Zoë", 1);
    fs.appendFileSync(at("alpha/one.ts"), "// 2\n");
    commit("Ben", 2);
    git("mv", "alpha/one.ts", "alpha/[o]*.ts");
    commit("Ben", 3);
    fs.appendFileSync(at("b.ts"), "// 2\n");
    commit("Zoë", 4);
    expect(await summary(at("alpha/[o]*.ts"))).toEqual([["Ben", 2, "2026-03-03"], ["Zoë", 1, "2026-03-01"]]);
    expect(await summary(at("alpha"), true)).toEqual([["Ben", 2, "2026-03-03"], ["Zoë", 1, "2026-03-01"]]);
    expect(await summary(project, true)).toEqual([["Zoë", 2, "2026-03-04"], ["Ben", 2, "2026-03-03"]]);
  });

  it("says why there are none", async () => {
    expect(await summary(at("b.ts"))).toBe("No commits yet.");
    commit("Ben", 1);
    fs.writeFileSync(at("new.ts"), "");
    expect(await summary(at("new.ts"))).toBe("No commits yet.");
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), "oberon-outside-"));
    expect(await summary(outside, true)).toBe("Not in a git repository.");
    fs.rmSync(outside, { recursive: true });
  });

  it("puts the rows into columns", () => {
    const lastCommit = new Date(2026, 2, 5, 12);
    expect(contributorRows([{ name: "日本", commits: 1200, lastCommit }, { name: "Benno", commits: 1, lastCommit }])).toEqual([
      "日本   1,200 commits  last 5 Mar 2026",
      "Benno      1 commit   last 5 Mar 2026",
    ]);
  });
});
