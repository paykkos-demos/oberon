import { reasonText } from "./git-status";
import { runGit } from "./run-git";

/** How a local branch compares with its remote one. Null if it was never pushed, "gone" if the remote one was deleted. */
export type RemoteState = { ahead: number; behind: number } | "gone" | null;

export interface Branch {
  /** The full name in git, such as `refs/heads/main`, which is different for each branch. */
  ref: string;
  /** Such as `main`, or `origin/main` for a remote branch. */
  name: string;
  isRemote: boolean;
  isCurrent: boolean;
  commit: string;
  /** git does not know when a branch was pushed. */
  lastCommit: Date;
  /** The name of the remote branch that a local one belongs to. */
  upstream: string | null;
  state: RemoteState;
  /** The folder of the other worktree that has this branch checked out. */
  otherWorktree: string | null;
  /** The remote of a remote branch. Null for a local one, and if git has no such remote any more. */
  remote: string | null;
  /** The name of a remote branch without its remote, which a local one gets. The same as `name` for a local branch. */
  localName: string;
}

export type Branches = { branches: Branch[]; remotes: string[] } | { error: string };

const LOCAL = "refs/heads/";
const REMOTE = "refs/remotes/";
const FIELDS = ["HEAD", "refname", "objectname", "committerdate:unix", "upstream", "upstream:track,nobracket", "worktreepath", "symref"];
const FORMAT = FIELDS.map((field) => `%(${field})%00`).join("");

const countIn = (track: string, word: string) => Number(new RegExp(`${word} (\\d+)`).exec(track)?.[1] ?? 0);

/** Reads the output of `git for-each-ref` with `FORMAT`. */
export function parseBranches(output: string, remotes: readonly string[]): Branch[] {
  const values = output.split("\0");
  const branches: Branch[] = [];
  for (let i = 0; i + FIELDS.length < values.length; i += FIELDS.length) {
    const [head, ref, commit, time, upstream, track, worktree, symref] = values.slice(i, i + FIELDS.length);
    // Such as `origin/HEAD`, which only points to another branch.
    if (symref !== "") continue;
    const isRemote = ref.startsWith(REMOTE);
    const name = ref.slice((isRemote ? REMOTE : LOCAL).length);
    // The name of a remote can have slashes too.
    const remote = isRemote ? remotes.filter((each) => name.startsWith(`${each}/`)).sort((a, b) => b.length - a.length)[0] : undefined;
    const isCurrent = head.trim() === "*";
    // A branch can also follow another local one, which says nothing about a push.
    const hasUpstream = upstream.startsWith(REMOTE);
    branches.push({
      ref,
      name,
      isRemote,
      isCurrent,
      commit,
      lastCommit: new Date(Number(time) * 1000),
      upstream: hasUpstream ? upstream.slice(REMOTE.length) : null,
      state: !hasUpstream ? null : track === "gone" ? "gone" : { ahead: countIn(track, "ahead"), behind: countIn(track, "behind") },
      otherWorktree: isCurrent || worktree === "" ? null : worktree,
      remote: remote ?? null,
      localName: remote === undefined ? name : name.slice(remote.length + 1),
    });
  }
  return branches;
}

/** Finds the remote branch of a local one that was pushed without setting an upstream, by its name. */
async function compareByName(root: string, branch: Branch, all: readonly Branch[], signal?: AbortSignal): Promise<Branch> {
  const remote = all.find((each) => each.isRemote && each.localName === branch.name);
  if (branch.isRemote || branch.upstream !== null || !remote) return branch;
  if (remote.commit === branch.commit) return { ...branch, upstream: remote.name, state: { ahead: 0, behind: 0 } };
  const { code, output } = await runGit(["rev-list", "--left-right", "--count", `${branch.ref}...${remote.ref}`], root, signal);
  if (code !== 0) return branch;
  const [ahead, behind] = output.trim().split("\t").map(Number);
  return { ...branch, upstream: remote.name, state: { ahead, behind } };
}

/** The local and the remote branches that git knows, the current one first, then those with the newest commits. */
export async function readBranches(root: string, signal?: AbortSignal): Promise<Branches> {
  const [list, remoteList] = await Promise.all([
    runGit(["for-each-ref", "--sort=refname", "--sort=-committerdate", `--format=${FORMAT}`, LOCAL, REMOTE], root, signal),
    runGit(["remote"], root, signal),
  ]);
  const failed = [list, remoteList].find(({ code }) => code !== 0);
  if (failed) return { error: reasonText(failed.problem?.message ?? failed.errors) };
  const remotes = remoteList.output.split("\n").filter((name) => name !== "");
  const all = parseBranches(list.output, remotes);
  const branches: Branch[] = [];
  // One after the other, because there can be many.
  for (const branch of all) branches.push(await compareByName(root, branch, all, signal));
  branches.sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent));
  return { branches, remotes };
}
