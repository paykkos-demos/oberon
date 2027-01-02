import fs from "node:fs";
import path from "node:path";
import { pathOfChange } from "./change-of-file";
import { readGitStatus, reasonText } from "./git-status";
import type { Branch } from "./read-branches";
import { runGit } from "./run-git";

/** Why Oberon does not switch to a branch. */
export interface SwitchProblem {
  text: string;
  /** The full paths of the files it is about. */
  paths?: string[];
}

export const REPLACED = "These files are not known to git here, and the other branch would replace them. Move or delete them first.";

/** The files in the folder of git that exist while something is going on. A rebase also has some of the others, so it is first. */
const OPERATIONS = [
  ["rebase-merge", "rebase"],
  ["rebase-apply", "rebase"],
  ["MERGE_HEAD", "merge"],
  ["CHERRY_PICK_HEAD", "cherry-pick"],
  ["REVERT_HEAD", "revert"],
  ["BISECT_LOG", "bisect"],
] as const;
const LOCKS = ["index.lock", "HEAD.lock"];

async function gitFolderProblem(root: string): Promise<SwitchProblem | null> {
  const names = [...OPERATIONS.map(([name]) => name), ...LOCKS];
  const { code, output, errors, problem } = await runGit(["rev-parse", ...names.flatMap((name) => ["--git-path", name])], root);
  if (code !== 0) return { text: reasonText(problem?.message ?? errors) };
  const files = output.trim().split("\n").map((file) => path.resolve(root, file));
  const exists = files.map((file) => fs.existsSync(file));
  const operation = OPERATIONS.find((_, i) => exists[i])?.[1];
  if (operation) return { text: `A ${operation} is in progress in this repository. Finish or abort it first, for example in a terminal.` };
  const locks = files.filter((_, i) => i >= OPERATIONS.length && exists[i]);
  if (locks.length === 0) return null;
  return {
    text: "Another git command is working in this repository. Try again when it is done. If there is none, one was cut off and left this behind, which you can delete:",
    paths: locks,
  };
}

/** Commits that were made without a branch. git would leave them behind, where they are hard to find again. */
async function hasLooseCommits(root: string): Promise<boolean> {
  const { code } = await runGit(["symbolic-ref", "--quiet", "HEAD"], root);
  if (code !== 1) return false;
  const { code: found, output } = await runGit(["for-each-ref", "--count=1", "--contains=HEAD", "--format=%(refname)"], root);
  return found === 0 && output.trim() === "";
}

const nameKey = (file: string) => file.normalize("NFC").toLowerCase();

/** Files that only the other branch has, although something is in their place on the disk. git does not know it, or ignores it. */
async function filesInTheWay(root: string, branch: Branch): Promise<string[]> {
  const { code, output } = await runGit(["diff-tree", "-r", "-z", "--no-renames", "--name-status", "--diff-filter=AD", "HEAD", branch.ref], root);
  if (code !== 0) return [];
  const fields = output.split("\0");
  const added: string[] = [];
  const deleted = new Set<string>();
  for (let i = 0; i + 1 < fields.length; i += 2) {
    if (fields[i] === "A") added.push(fields[i + 1]);
    else deleted.add(nameKey(fields[i + 1]));
  }
  return added
    // On macOS and Windows, the old file is found under the new name if only its case is different.
    .filter((file) => !deleted.has(nameKey(file)))
    .map((file) => pathOfChange(root, file))
    // A folder can be empty after the switch, which only git knows.
    .filter((file) => {
      try {
        return !fs.lstatSync(file).isDirectory();
      } catch {
        return false;
      }
    });
}

const isAbove = (a: string, b: string) => b.startsWith(`${a}/`);

/** What stands in the way of a switch to one branch. */
async function branchProblem(root: string, branch: Branch, branches: readonly Branch[]): Promise<SwitchProblem | null> {
  if (branch.isCurrent) return { text: `${branch.name} is already the current branch.` };
  if (branch.otherWorktree !== null) {
    return { text: `${branch.name} is checked out in another worktree, and git allows that only once:`, paths: [branch.otherWorktree] };
  }
  const locals = branch.isRemote ? branches.filter((each) => !each.isRemote).map(({ name }) => name) : [];
  const name = branch.localName;
  if (locals.includes(name)) return { text: `There is already a local branch ${name}. Choose that one in the list of local branches.` };
  const clash = locals.find((each) => isAbove(each, name) || isAbove(name, each));
  if (clash !== undefined) return { text: `git cannot create a local branch ${name} beside the local branch ${clash}.` };
  const paths = await filesInTheWay(root, branch);
  return paths.length === 0 ? null : { text: REPLACED, paths };
}

/** Everything that is known to stand in the way of a switch, or null. Without a branch, only what counts for all of them. */
export async function switchProblem(root: string, branch: Branch | null, branches: readonly Branch[]): Promise<SwitchProblem | null> {
  const inGit = await gitFolderProblem(root);
  if (inGit) return inGit;

  const status = await readGitStatus(root);
  if (status.error !== null) return { text: status.error };
  const changes = [...status.staged, ...status.unstaged].filter(({ kind }) => kind !== "untracked");
  const paths = [...new Set(changes.map((change) => pathOfChange(root, change.path)))];
  if (paths.length > 0) {
    const files = paths.length === 1 ? "This file has" : `${paths.length} files have`;
    return { text: `${files} changes that are not committed. Commit, stash or discard them first.`, paths };
  }

  if (await hasLooseCommits(root)) {
    return { text: "No branch is checked out, and the last commits are in no branch, so you would lose sight of them. Create a branch for them first, for example with git branch <name>." };
  }
  return branch && branchProblem(root, branch, branches);
}
