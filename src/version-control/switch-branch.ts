import { pathOfChange } from "./change-of-file";
import { readGitStatus, reasonText } from "./git-status";
import type { Branch } from "./read-branches";
import { runGit, runGitAlone, type GitOutput } from "./run-git";
import { REPLACED, type SwitchProblem } from "./switch-problem";

export interface SwitchResult {
  isSwitched: boolean;
  /** Why it failed, or what git complained about although it worked, such as a failing hook. */
  problem: SwitchProblem | null;
}

const failure = ({ problem, errors }: GitOutput): SwitchProblem => ({ text: reasonText(problem?.message ?? errors) });

/** git refuses to replace files it does not know, and lists them with a tab before each. */
async function refusal(root: string, result: GitOutput): Promise<SwitchProblem> {
  const files = result.errors.split("\n").filter((line) => line.startsWith("\t")).map((line) => pathOfChange(root, line.trim()));
  if (/untracked working tree files would be/.test(result.errors) && files.length > 0) {
    return { text: REPLACED, paths: files };
  }
  const { staged, unstaged } = await readGitStatus(root);
  const isChanged = [...staged, ...unstaged].some(({ kind }) => kind !== "untracked");
  const { text } = failure(result);
  // Such as on a full disk. There were no changes before.
  return { text: isChanged ? `${text}\n\ngit stopped halfway, so some files have changed already. See the version control tab.` : text };
}

/** Switches to a branch. For a remote one, it first creates the local branch, and deletes it again if the switch fails. */
export async function switchBranch(root: string, branch: Branch): Promise<SwitchResult> {
  const name = branch.localName;
  if (branch.isRemote) {
    // Before the switch, because git would only notice after it has changed the files that the branch cannot be created.
    const created = await runGitAlone(["branch", "--track", name, branch.ref], root);
    if (created.code !== 0) return { isSwitched: false, problem: failure(created) };
  }
  // By default, git replaces files that it ignores, such as `.env`, without a word.
  const result = await runGitAlone(["switch", "--quiet", "--no-guess", "--no-overwrite-ignore", name], root);
  if (result.code === 0) return { isSwitched: true, problem: null };
  // The code can also come from a hook, which runs after the switch.
  const head = await runGit(["symbolic-ref", "--quiet", "HEAD"], root);
  if (head.output.trim() === `refs/heads/${name}`) return { isSwitched: true, problem: failure(result) };
  const problem = await refusal(root, result);
  if (branch.isRemote) await runGitAlone(["branch", "-D", name], root);
  return { isSwitched: false, problem };
}
