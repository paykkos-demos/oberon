import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { parseStatus, type GitStatus } from "./parse-status";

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

export function readGitStatus(root: string, signal?: AbortSignal): Promise<GitResult> {
  return new Promise((resolve) => {
    // Without the optional locks, this cannot get in the way of a git command the user runs.
    const args = ["--no-optional-locks", "status", "--porcelain=v2", "--branch", "--untracked-files=all", "-z"];
    // In English, because the text of the error tells whether there is a repository.
    const env = { ...process.env, LC_ALL: "C" };
    const git = spawn("git", args, { cwd: root, env, signal, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    let errors = "";
    git.stdout.setEncoding("utf8");
    git.stdout.on("data", (text: string) => {
      output += text;
    });
    git.stderr.setEncoding("utf8");
    git.stderr.on("data", (text: string) => {
      errors += text;
    });
    git.on("error", (error: NodeJS.ErrnoException) => {
      // A missing folder gives the same error as a missing git.
      if (!existsSync(root)) resolve(NO_REPOSITORY);
      else resolve(failed(error.code === "ENOENT" ? "Git is not installed, or not in the PATH." : error.message));
    });
    git.on("close", (code) => {
      if (code === 0) resolve({ ...parseStatus(output), error: null });
      else resolve(/not a git repository/i.test(errors) ? NO_REPOSITORY : failed(errors));
    });
  });
}

/** What to say in place of the branch. */
export const noBranchText = (error: string | null) => (error === null ? "no git repository" : "git error");
