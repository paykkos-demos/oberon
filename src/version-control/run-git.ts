import { spawn } from "node:child_process";

export interface GitOutput {
  /** Null if git did not run to its end. */
  code: number | null;
  output: string;
  errors: string;
  /** Why git could not run. */
  problem: NodeJS.ErrnoException | null;
  /** Whether git was stopped because its output got longer than `maxLength`. */
  isCut: boolean;
}

/** Runs git in a folder. The signal ends it. */
export function runGit(args: readonly string[], cwd: string, signal?: AbortSignal, maxLength = Infinity): Promise<GitOutput> {
  return new Promise((resolve) => {
    // Without the optional locks, this cannot get in the way of a git command the user runs.
    const git = spawn("git", ["--no-optional-locks", ...args], {
      cwd,
      // In English, because the text of an error tells what is wrong.
      env: { ...process.env, LC_ALL: "C" },
      signal,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const result: GitOutput = { code: null, output: "", errors: "", problem: null, isCut: false };
    git.stdout.setEncoding("utf8");
    git.stdout.on("data", (text: string) => {
      if (result.isCut) return;
      result.output += text;
      if (result.output.length <= maxLength) return;
      result.isCut = true;
      git.kill();
    });
    git.stderr.setEncoding("utf8");
    git.stderr.on("data", (text: string) => {
      result.errors += text;
    });
    git.on("error", (problem) => resolve({ ...result, problem }));
    git.on("close", (code) => resolve({ ...result, code }));
  });
}
