import { reasonText } from "./git-status";
import { runGitAlone } from "./run-git";

const NEEDS_ANSWER = /terminal prompts disabled|could not read (username|password)|permission denied|host key verification failed/i;

/** What git said about a remote, with a hint if it wanted to ask something. */
export function explainRemoteProblem(message: string): string {
  const text = reasonText(message);
  return NEEDS_ANSWER.test(text) ? `${text}\n\nOberon cannot answer questions of git, such as for a password. Run git fetch once in a terminal.` : text;
}

/** Gets the newest state of one or all remotes, without changing any file or local branch. Returns why it failed, or null. */
export async function fetchBranches(root: string, signal: AbortSignal, remote = "--all"): Promise<string | null> {
  const { code, errors, problem } = await runGitAlone(["fetch", "--quiet", remote], root, signal);
  return code === 0 ? null : explainRemoteProblem(problem?.message ?? errors);
}
