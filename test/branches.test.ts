import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { ageText, branchDetails, syncCounts } from "../src/version-control/branch-text";
import { countOwnCommits, deleteBranch } from "../src/version-control/delete-branch";
import { canPull, pullBranch } from "../src/version-control/pull-branch";
import { pushBranch, pushTarget } from "../src/version-control/push-branch";
import { fetchBranches } from "../src/version-control/fetch-branches";
import { readBranches, type Branch } from "../src/version-control/read-branches";
import { switchBranch } from "../src/version-control/switch-branch";
import { switchProblem } from "../src/version-control/switch-problem";
import { createBranchRepository, type BranchRepository } from "./utils/branch-repository";

let repo: BranchRepository;
beforeEach(() => {
  repo = createBranchRepository();
});
afterEach(() => repo.remove());

const read = async (): Promise<Branch[]> => {
  const result = await readBranches(repo.root);
  if ("error" in result) throw new Error(result.error);
  return result.branches;
};
const find = async (name: string) => (await read()).find((branch) => branch.name === name)!;
const problemFor = async (name: string) => {
  const branches = await read();
  return switchProblem(repo.root, branches.find((branch) => branch.name === name)!, branches);
};
const repositoryProblem = async () => switchProblem(repo.root, null, await read());
const at = (name: string) => path.join(repo.root, name);
const text = (name: string) => fs.readFileSync(at(name), "utf8");

describe("readBranches", () => {
  it("lists local and remote branches, the current one first, without origin/HEAD", async () => {
    repo.git("remote", "set-head", "origin", "main");
    const branches = await read();
    expect(branches[0]).toMatchObject({ name: "main", isCurrent: true, upstream: "origin/main", state: { ahead: 0, behind: 0 } });
    expect(branches.map(({ name }) => name).sort()).toEqual(["feat/local", "main", "origin/feat/remote", "origin/main"]);
    expect(branches.find(({ name }) => name === "origin/feat/remote")).toMatchObject({ isRemote: true, localName: "feat/remote" });
    expect(Math.abs(Date.now() - branches[0].lastCommit.getTime())).toBeLessThan(60_000);
  });

  it("tells what is not pushed, not pulled, never pushed and deleted", async () => {
    expect(syncCounts(await find("feat/local"))).toEqual({ push: "", pull: null });
    repo.git("commit", "-q", "--allow-empty", "-m", "a");
    repo.git("commit", "-q", "--allow-empty", "-m", "b");
    repo.gitIn(repo.other, "commit", "-q", "--allow-empty", "-m", "c");
    repo.gitIn(repo.other, "push", "-q");
    expect(syncCounts(await find("main"))).toEqual({ push: "2", pull: null });
    expect(await fetchBranches(repo.root, new AbortController().signal)).toBeNull();
    const main = await find("main");
    expect(syncCounts(main)).toEqual({ push: "2", pull: "1" });
    expect(branchDetails(main)[1]).toStartWith("current branch, 2 commits not pushed, 1 commit not pulled, last commit ");
    repo.git("update-ref", "-d", "refs/remotes/origin/main");
    expect((await find("main")).state).toBe("gone");
  });

  it("finds the remote branch of one that was pushed without an upstream", async () => {
    repo.git("push", "-q", "origin", "feat/local");
    expect(await find("feat/local")).toMatchObject({ upstream: "origin/feat/local", state: { ahead: 0, behind: 0 } });
    repo.git("switch", "-q", "feat/local");
    repo.git("commit", "-q", "--allow-empty", "-m", "a");
    expect(syncCounts(await find("feat/local"))).toEqual({ push: "1", pull: null });
  });

  it("says why it failed", async () => {
    const result = await readBranches(path.dirname(repo.root));
    expect("error" in result && result.error).toContain("not a git repository");
  });

  it("says why a fetch failed", async () => {
    repo.git("remote", "set-url", "origin", "/nowhere");
    expect(await fetchBranches(repo.root, new AbortController().signal)).toContain("/nowhere");
  });
});

describe("switchProblem", () => {
  it("finds none in a clean repository, also with stashed changes and new files", async () => {
    repo.write("shared.ts", "stashed");
    repo.git("stash", "-q");
    repo.write("new.ts", "");
    expect(await problemFor("feat/local")).toBeNull();
  });

  it("names the files with changes, staged or not", async () => {
    repo.write("shared.ts", "changed");
    repo.write("staged.ts", "");
    repo.git("add", "staged.ts");
    expect((await problemFor("feat/local"))?.paths?.sort()).toEqual([at("shared.ts"), at("staged.ts")]);
  });

  it("knows a merge, a rebase and a lock", async () => {
    repo.git("switch", "-qc", "clash");
    repo.write("shared.ts", "clash");
    repo.git("commit", "-qam", "clash");
    expect(() => repo.git("merge", "feat/local")).toThrow();
    expect((await repositoryProblem())?.text).toContain("A merge is in progress");
    repo.git("merge", "--abort");
    expect(() => repo.git("rebase", "feat/local")).toThrow();
    expect((await repositoryProblem())?.text).toContain("A rebase is in progress");
    repo.git("rebase", "--abort");
    const lock = path.join(repo.root, ".git/index.lock");
    fs.writeFileSync(lock, "");
    expect((await repositoryProblem())?.paths).toEqual([lock]);
  });

  it("knows another worktree, a local branch with the name of a remote one, and commits without a branch", async () => {
    const worktree = path.join(path.dirname(repo.root), "tree");
    repo.git("worktree", "add", "-q", worktree, "feat/local");
    expect((await problemFor("feat/local"))?.paths).toEqual([worktree]);
    expect((await problemFor("origin/main"))?.text).toContain("already a local branch main");
    repo.git("switch", "-q", "--detach");
    expect(await problemFor("main")).toBeNull();
    repo.git("commit", "-q", "--allow-empty", "-m", "loose");
    expect((await problemFor("main"))?.text).toContain("No branch is checked out");
  });
});

describe("switchProblem for one branch", () => {
  it("knows files that the branch would replace, also ignored ones", async () => {
    repo.write("local.ts", "mine");
    expect((await problemFor("feat/local"))?.paths).toEqual([at("local.ts")]);
    fs.writeFileSync(path.join(repo.root, ".git/info/exclude"), "*.ts\n");
    expect((await problemFor("feat/local"))?.paths).toEqual([at("local.ts")]);
    expect(await problemFor("origin/feat/remote")).toBeNull();
  });

  it("has no problem with a file whose case is different", async () => {
    repo.git("switch", "-qc", "case");
    repo.git("mv", "same.ts", "Same.ts");
    repo.git("commit", "-qm", "case");
    expect(await problemFor("main")).toBeNull();
    expect((await switchBranch(repo.root, await find("main"))).isSwitched).toBe(true);
  });

  it("knows the current branch, and a name that git cannot create", async () => {
    expect((await problemFor("main"))?.text).toContain("already the current branch");
    repo.git("branch", "-m", "feat/local", "feat");
    expect((await problemFor("origin/feat/remote"))?.text).toContain("beside the local branch feat.");
  });

  it("only looks at the repository without a branch", async () => {
    repo.write("local.ts", "mine");
    expect(await switchProblem(repo.root, null, await read())).toBeNull();
    repo.write("shared.ts", "changed");
    expect((await switchProblem(repo.root, null, await read()))?.paths).toEqual([at("shared.ts")]);
  });
});

describe("deleteBranch", () => {
  const onRemote = (name: string) => repo.git("ls-remote", "origin", `refs/heads/${name}`) !== "";

  it("counts the commits that only a branch has", async () => {
    repo.git("remote", "set-head", "origin", "main");
    expect(await countOwnCommits(repo.root, await find("feat/local"))).toBe(1);
    expect(await countOwnCommits(repo.root, await find("origin/feat/remote"))).toBe(1);
    repo.git("switch", "-q", "feat/local");
    repo.write("shared.ts", "stashed");
    repo.git("stash", "-q");
    repo.git("switch", "-q", "main");
    expect(await countOwnCommits(repo.root, await find("feat/local"))).toBe(1);
    repo.git("branch", "copy", "feat/local");
    expect(await countOwnCommits(repo.root, await find("feat/local"))).toBe(0);
  });

  it("deletes a local branch, and only on this computer", async () => {
    repo.git("push", "-qu", "origin", "feat/local");
    expect(await deleteBranch(repo.root, await find("feat/local"))).toBeNull();
    expect((await read()).map(({ name }) => name).sort()).toEqual(["main", "origin/feat/local", "origin/feat/remote", "origin/main"]);
    expect(onRemote("feat/local")).toBe(true);
  });

  it("deletes a remote branch, and keeps the local one", async () => {
    repo.git("push", "-qu", "origin", "feat/local");
    expect(await deleteBranch(repo.root, await find("origin/feat/local"))).toBeNull();
    expect(onRemote("feat/local")).toBe(false);
    expect((await find("feat/local")).state).toBe("gone");
  });

  it("keeps a branch with commits that the user was not told about", async () => {
    const [local, remote] = [await find("feat/local"), await find("origin/feat/remote")];
    repo.git("branch", "-f", "feat/local", "main");
    expect(await deleteBranch(repo.root, local)).toContain("has changed");
    repo.gitIn(repo.other, "switch", "-q", "feat/remote");
    repo.gitIn(repo.other, "commit", "-q", "--allow-empty", "-m", "new");
    repo.gitIn(repo.other, "push", "-q");
    expect(await deleteBranch(repo.root, remote)).toContain("has changed");
    expect([repo.git("branch", "--list", "feat/local") !== "", onRemote("feat/remote")]).toEqual([true, true]);
  });

  it("says why git refuses", async () => {
    repo.git("worktree", "add", "-q", path.join(path.dirname(repo.root), "tree"), "feat/local");
    expect(await deleteBranch(repo.root, await find("feat/local"))).toContain("worktree");
  });
});

describe("pullBranch", () => {
  const pull = async () => {
    const branches = await read();
    return pullBranch(repo.root, branches.find(({ isCurrent }) => isCurrent)!, branches, new AbortController().signal);
  };
  const pushFromOther = (name: string, text: string) => {
    fs.writeFileSync(path.join(repo.other, name), text);
    repo.gitIn(repo.other, "add", "-A");
    repo.gitIn(repo.other, "commit", "-qm", "theirs");
    repo.gitIn(repo.other, "push", "-q");
  };
  const text = (name: string) => fs.readFileSync(path.join(repo.root, name), "utf8");

  it("gets new commits, and says if there are none", async () => {
    expect(await pull()).toEqual({ hasNews: false });
    pushFromOther("shared.ts", "theirs");
    expect(await pull()).toEqual({ hasNews: true });
    expect(text("shared.ts")).toBe("theirs");
  });

  it("changes nothing if both sides have commits", async () => {
    pushFromOther("new.ts", "theirs");
    repo.git("commit", "-q", "--allow-empty", "-m", "mine");
    const before = repo.git("rev-parse", "HEAD");
    expect(await pull()).toEqual({ problem: expect.stringContaining("both have commits") as string });
    expect([repo.git("rev-parse", "HEAD"), repo.git("status", "--porcelain")]).toEqual([before, ""]);
  });

  it("never replaces changed or ignored files", async () => {
    repo.write(".git/info/exclude", "secret.txt\n");
    repo.write("secret.txt", "mine");
    pushFromOther("secret.txt", "theirs");
    expect(await pull()).toHaveProperty("problem");
    expect(text("secret.txt")).toBe("mine");
    fs.rmSync(path.join(repo.root, "secret.txt"));
    repo.write("shared.ts", "mine");
    pushFromOther("shared.ts", "theirs");
    expect(await pull()).toEqual({ problem: expect.stringContaining("shared.ts") as string });
    expect(text("shared.ts")).toBe("mine");
  });

  it("is only offered for the current branch, and only if there is something to pull", async () => {
    expect((await read()).filter(canPull)).toEqual([]);
    pushFromOther("shared.ts", "theirs");
    repo.git("fetch", "-q");
    expect((await read()).filter(canPull).map(({ name }) => name)).toEqual(["main"]);
    repo.git("switch", "-q", "feat/local");
    expect((await read()).filter(canPull)).toEqual([]);
  });
});

describe("pushBranch", () => {
  const targetOf = async (name: string) => pushTarget(await find(name), await read(), ["origin"]);
  const push = async (name: string) => pushBranch(repo.root, await find(name), (await targetOf(name))!, new AbortController().signal);

  it("pushes a new branch, and sets its upstream", async () => {
    expect(await targetOf("main")).toBeNull();
    expect(pushTarget(await find("feat/local"), await read(), [])).toBeNull();
    expect(await targetOf("feat/local")).toEqual({ remote: "origin", name: "origin/feat/local", isNew: true });
    expect(await push("feat/local")).toBeNull();
    expect(await find("feat/local")).toMatchObject({ upstream: "origin/feat/local", state: { ahead: 0, behind: 0 } });
    expect(await targetOf("feat/local")).toBeNull();
  });

  it("never pushes to a branch of another name", async () => {
    repo.git("switch", "-qc", "feat/new", "--track", "origin/main");
    repo.git("commit", "-q", "--allow-empty", "-m", "mine");
    const main = repo.git("ls-remote", "origin", "refs/heads/main");
    expect(await targetOf("feat/new")).toMatchObject({ name: "origin/feat/new", isNew: true });
    expect(await push("feat/new")).toBeNull();
    expect(repo.git("ls-remote", "origin", "refs/heads/main")).toBe(main);
    expect((await find("feat/new")).upstream).toBe("origin/feat/new");
  });

  it("forces nothing if the remote has other commits", async () => {
    repo.gitIn(repo.other, "commit", "-q", "--allow-empty", "-m", "theirs");
    repo.gitIn(repo.other, "push", "-q");
    repo.git("commit", "-q", "--allow-empty", "-m", "mine");
    const before = repo.git("ls-remote", "origin", "refs/heads/main");
    expect(await push("main")).toContain("Pull them first");
    expect(repo.git("ls-remote", "origin", "refs/heads/main")).toBe(before);
    repo.git("fetch", "-q");
    expect(await targetOf("main")).toBeNull();
  });
});

describe("switchBranch", () => {
  it("switches, and creates the local branch of a remote one", async () => {
    expect(await switchBranch(repo.root, await find("feat/local"))).toEqual({ isSwitched: true, problem: null });
    expect(repo.branch()).toBe("feat/local");
    expect(await switchBranch(repo.root, await find("origin/feat/remote"))).toEqual({ isSwitched: true, problem: null });
    expect(repo.branch()).toBe("feat/remote");
    expect(await find("feat/remote")).toMatchObject({ upstream: "origin/feat/remote" });
  });

  it("never replaces files that git does not know or ignores, and leaves no branch behind", async () => {
    repo.write("local.ts", "mine");
    const result = await switchBranch(repo.root, await find("feat/local"));
    expect(result).toMatchObject({ isSwitched: false, problem: { paths: [at("local.ts")] } });
    fs.writeFileSync(path.join(repo.root, ".git/info/exclude"), "*.ts\n");
    expect(await switchBranch(repo.root, await find("feat/local"))).toMatchObject({ isSwitched: false, problem: { paths: [at("local.ts")] } });
    expect(text("local.ts")).toBe("mine");
    repo.write("remote.ts", "mine");
    expect((await switchBranch(repo.root, await find("origin/feat/remote"))).problem?.paths).toEqual([at("remote.ts")]);
    expect([repo.branch(), text("remote.ts"), repo.git("branch", "--list", "feat/remote")]).toEqual(["main", "mine", ""]);
  });

  it("changes nothing if the local branch cannot be created", async () => {
    repo.git("branch", "-m", "feat/local", "feat");
    const { isSwitched, problem } = await switchBranch(repo.root, await find("origin/feat/remote"));
    expect([isSwitched, repo.branch(), fs.existsSync(at("remote.ts"))]).toEqual([false, "main", false]);
    expect(problem?.text).toContain("refs/heads/feat");
  });

  it.skipIf(process.platform === "win32")("knows that it worked although a hook failed", async () => {
    fs.mkdirSync(path.join(repo.root, ".git/hooks"), { recursive: true });
    fs.writeFileSync(path.join(repo.root, ".git/hooks/post-checkout"), "#!/bin/sh\necho no tools >&2\nexit 1\n", { mode: 0o755 });
    expect(await switchBranch(repo.root, await find("feat/local"))).toEqual({ isSwitched: true, problem: { text: "no tools" } });
  });
});

it("writes ages in one unit", () => {
  const ago = (minutes: number) => ageText(new Date(0), minutes * 60_000);
  const [hour, day] = [60, 24 * 60];
  expect([0, 1, 5, hour, 3 * hour, day, 10 * day, 20 * day, 90 * day, 800 * day].map(ago)).toEqual([
    "now", "1min ago", "5min ago", "60min ago", "3h ago", "24h ago", "10d ago", "2w ago", "3mo ago", "2y ago",
  ]);
});
