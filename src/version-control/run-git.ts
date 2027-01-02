import { spawn, type SpawnOptions } from "node:child_process";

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
export const runGit = (args: readonly string[], cwd: string, signal?: AbortSignal, maxLength = Infinity) =>
  start(args, { cwd, signal }, maxLength);

/**
 * For commands that can ask for a password, or run scripts of the user. They cannot reach the terminal, where a question
 * would go across the screen of Oberon, so git fails instead. They also go on if Oberon quits. `input` is what git reads from its input.
 */
export const runGitAlone = (args: readonly string[], cwd: string, signal?: AbortSignal, input?: string) =>
  // On Windows, git would get a window of its own.
  start(args, { cwd, signal, detached: process.platform !== "win32" }, Infinity, input);

function start(args: readonly string[], options: Pick<SpawnOptions, "cwd" | "signal" | "detached">, maxLength = Infinity, input?: string): Promise<GitOutput> {
  return new Promise((resolve) => {
    // Without the optional locks, this cannot get in the way of a git command the user runs.
    const git = spawn("git", ["--no-optional-locks", ...args], {
      ...options,
      // In English, because the text of an error tells what is wrong.
      env: { ...process.env, LC_ALL: "C", GIT_TERMINAL_PROMPT: "0" },
      stdio: ["pipe", "pipe", "pipe"],
    });
    // Without an `input`, it is empty. git can end without reading all of it.
    git.stdin.on("error", () => {});
    git.stdin.end(input);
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
