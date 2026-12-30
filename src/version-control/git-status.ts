import { spawn } from "node:child_process";

export interface GitStatus {
  /** The current branch, the short commit id if no branch is checked out, or null outside a repository. */
  branch: string | null;
  /** The number of files that are changed or new. */
  changes: number;
}

export const NO_REPOSITORY: GitStatus = { branch: null, changes: 0 };

const SHORT_ID_LENGTH = 7;

/** Reads the output of `git status --porcelain=v2 --branch`: headers start with `#`, every other line is a file. */
export function parseStatus(output: string): GitStatus {
  const lines = output.split("\n").filter((line) => line !== "");
  const header = (name: string) => lines.find((line) => line.startsWith(`# ${name} `))?.slice(name.length + 3);
  const head = header("branch.head") ?? null;
  return {
    branch: head === "(detached)" ? (header("branch.oid")?.slice(0, SHORT_ID_LENGTH) ?? null) : head,
    changes: lines.filter((line) => !line.startsWith("#")).length,
  };
}

export function readGitStatus(root: string, signal?: AbortSignal): Promise<GitStatus> {
  return new Promise((resolve) => {
    // Without the optional locks, this cannot get in the way of a git command the user runs.
    const args = ["--no-optional-locks", "status", "--porcelain=v2", "--branch", "--untracked-files=all"];
    const git = spawn("git", args, { cwd: root, signal, stdio: ["ignore", "pipe", "ignore"] });
    let output = "";
    git.stdout.setEncoding("utf8");
    git.stdout.on("data", (text: string) => {
      output += text;
    });
    git.on("error", () => resolve(NO_REPOSITORY));
    git.on("close", (code) => resolve(code === 0 ? parseStatus(output) : NO_REPOSITORY));
  });
}
