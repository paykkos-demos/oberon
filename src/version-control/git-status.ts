import { spawn } from "node:child_process";
import { parseStatus, type GitStatus } from "./parse-status";

export const NO_REPOSITORY: GitStatus = { branch: null, staged: [], unstaged: [], fileCount: 0 };

export function readGitStatus(root: string, signal?: AbortSignal): Promise<GitStatus> {
  return new Promise((resolve) => {
    // Without the optional locks, this cannot get in the way of a git command the user runs.
    const args = ["--no-optional-locks", "status", "--porcelain=v2", "--branch", "--untracked-files=all", "-z"];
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
