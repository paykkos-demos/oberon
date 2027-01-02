import fs from "node:fs";
import path from "node:path";
import { readGitStatus, reasonText } from "./git-status";
import { runGit, runGitAlone } from "./run-git";

export interface LastCommit {
  message: string;
  /** Whether a remote branch has it, as git knew it at the last fetch. */
  isPushed: boolean;
}

/** What a commit would do. */
export interface CommitInfo {
  /** The current branch, or the short id of the commit if no branch is checked out. */
  branch: string;
  stagedCount: number;
  hasConflicts: boolean;
  /** Null before the first commit. */
  last: LastCommit | null;
  /** The message that git suggests during a merge, or null if there is none to finish. */
  mergeMessage: string | null;
}

async function readLastCommit(root: string): Promise<LastCommit | null> {
  const [log, remote] = await Promise.all([
    runGit(["log", "-1", "--format=%B"], root),
    runGit(["for-each-ref", "--count=1", "--contains=HEAD", "--format=%(refname)", "refs/remotes/"], root),
  ]);
  return log.code === 0 ? { message: log.output.trim(), isPushed: remote.output.trim() !== "" } : null;
}

async function readMergeMessage(root: string): Promise<string | null> {
  const { code } = await runGit(["rev-parse", "--verify", "--quiet", "MERGE_HEAD"], root);
  if (code !== 0) return null;
  const { output } = await runGit(["rev-parse", "--git-path", "MERGE_MSG"], root);
  try {
    const lines = fs.readFileSync(path.resolve(root, output.trim()), "utf8").split("\n");
    // Such as the list of the files that had conflicts.
    return lines.filter((line) => !line.startsWith("#")).join("\n").trim();
  } catch {
    return "";
  }
}

export async function readCommitInfo(root: string): Promise<CommitInfo | { error: string }> {
  const [status, last, mergeMessage] = await Promise.all([readGitStatus(root), readLastCommit(root), readMergeMessage(root)]);
  if (status.error !== null || status.branch === null) return { error: status.error ?? "This folder has no git repository." };
  const hasConflicts = status.unstaged.some(({ kind }) => kind === "conflict");
  return { branch: status.branch, stagedCount: status.staged.length, hasConflicts, last, mergeMessage };
}

/** Commits what is staged. With `isAmend`, it replaces the last commit. Returns why it failed, or null. */
export async function commitStaged(root: string, message: string, isAmend: boolean, signal: AbortSignal): Promise<string | null> {
  // `whitespace` keeps lines that start with #, which would be comments in an editor.
  const args = ["commit", "--quiet", "--cleanup=whitespace", "--file=-", ...(isAmend ? ["--amend"] : [])];
  const { code, output, errors, problem } = await runGitAlone(args, root, signal, message);
  if (code === 0) return null;
  // Hooks write to both.
  return reasonText(problem?.message ?? (errors.trim() || output));
}
