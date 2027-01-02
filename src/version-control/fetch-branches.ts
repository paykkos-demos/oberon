import { reasonText } from "./git-status";
import { runGitAlone } from "./run-git";

const NEEDS_ANSWER = /terminal prompts disabled|could not read (username|password)|permission denied|host key verification failed/i;

/** Gets the newest state of all remotes, without changing any file or local branch. Returns why it failed, or null. */
export async function fetchBranches(root: string, signal: AbortSignal): Promise<string | null> {
  const { code, errors, problem } = await runGitAlone(["fetch", "--all", "--quiet"], root, signal);
  if (code === 0) return null;
  const text = reasonText(problem?.message ?? errors);
  return NEEDS_ANSWER.test(text) ? `${text}\n\nOberon cannot answer questions of git, such as for a password. Run git fetch once in a terminal.` : text;
}
