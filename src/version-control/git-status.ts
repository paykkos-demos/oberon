import { existsSync } from "node:fs";
import { parseStatus, type GitStatus } from "./parse-status";
import { runGit } from "./run-git";

export interface GitResult extends GitStatus {
  /** Why git failed. Null also outside a repository, which is not an error. */
  error: string | null;
}

export const NO_REPOSITORY: GitResult = { branch: null, staged: [], unstaged: [], fileCount: 0, error: null };

const MAX_ERROR_LENGTH = 300;

function failed(message: string): GitResult {
  const text = message.trim() || "It gave no reason.";
  return { ...NO_REPOSITORY, error: text.length > MAX_ERROR_LENGTH ? `${text.slice(0, MAX_ERROR_LENGTH)}…` : text };
}

export async function readGitStatus(root: string, signal?: AbortSignal): Promise<GitResult> {
  const args = ["status", "--porcelain=v2", "--branch", "--untracked-files=all", "-z"];
  const { code, output, errors, problem } = await runGit(args, root, signal);
  if (problem) {
    // A missing folder gives the same error as a missing git.
    if (!existsSync(root)) return NO_REPOSITORY;
    return failed(problem.code === "ENOENT" ? "Git is not installed, or not in the PATH." : problem.message);
  }
  if (code === 0) return { ...parseStatus(output), error: null };
  return /not a git repository/i.test(errors) ? NO_REPOSITORY : failed(errors);
}

/** What to say in place of the branch. */
export const noBranchText = (error: string | null) => (error === null ? "no git repository" : "git error");
