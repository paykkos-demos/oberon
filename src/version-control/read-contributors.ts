import { spawn } from "node:child_process";
import path from "node:path";

export interface Contributor {
  name: string;
  commits: number;
  lastCommit: Date;
}

/** The people who committed to an item, those with the most commits first, or why there are none. */
export type Contributors = { people: readonly Contributor[] } | { problem: string };

const NO_COMMITS: Contributors = { problem: "No commits yet." };

/** Adds one line of `git log`: the time in seconds, a tab and the name. */
function addCommit(people: Map<string, Contributor>, line: string): void {
  const tab = line.indexOf("\t");
  if (tab < 0) return;
  const name = line.slice(tab + 1) || "Unknown";
  const date = new Date(Number(line.slice(0, tab)) * 1000);
  const known = people.get(name);
  if (!known) people.set(name, { name, commits: 1, lastCommit: date });
  else {
    known.commits++;
    if (date > known.lastCommit) known.lastCommit = date;
  }
}

function problemOf(errors: string): Contributors {
  if (/not a git repository/i.test(errors)) return { problem: "Not in a git repository." };
  if (/does not have any commits/i.test(errors)) return NO_COMMITS;
  return { problem: errors.trim().split("\n")[0] || "Git failed without a reason." };
}

/**
 * Reads who committed to a file, also under its earlier names, or to anything in a folder. People are told apart by their name,
 * because many have several addresses. Merges do not count. The signal ends git.
 */
export function readContributors(file: string, isDirectory: boolean, signal: AbortSignal): Promise<Contributors> {
  return new Promise((resolve) => {
    // Without the first option, signs such as `*` in a name would be a pattern.
    const args = ["--literal-pathspecs", "--no-optional-locks", "log", "--no-merges", "--no-show-signature", "--encoding=UTF-8", "--format=%at%x09%aN"];
    args.push(...(isDirectory ? ["--", "."] : ["--follow", "--", path.basename(file)]));
    const git = spawn("git", args, {
      cwd: isDirectory ? file : path.dirname(file),
      // In English, because the text of the error tells what is wrong.
      env: { ...process.env, LC_ALL: "C" },
      signal,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const people = new Map<string, Contributor>();
    let rest = "";
    let errors = "";
    git.stdout.setEncoding("utf8");
    git.stdout.on("data", (text: string) => {
      const lines = (rest + text).split("\n");
      rest = lines.pop()!;
      for (const line of lines) addCommit(people, line);
    });
    git.stderr.setEncoding("utf8");
    git.stderr.on("data", (text: string) => {
      errors += text;
    });
    git.on("error", (error: NodeJS.ErrnoException) => {
      resolve({ problem: error.code === "ENOENT" ? "Git is not installed, or the folder is gone." : error.message });
    });
    git.on("close", (code) => {
      if (code !== 0) return resolve(problemOf(errors));
      addCommit(people, rest);
      const sorted = [...people.values()].sort((a, b) => b.commits - a.commits || b.lastCommit.getTime() - a.lastCommit.getTime());
      resolve(sorted.length === 0 ? NO_COMMITS : { people: sorted });
    });
  });
}
