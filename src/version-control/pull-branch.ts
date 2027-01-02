import { fetchBranches } from "./fetch-branches";
import { reasonText } from "./git-status";
import type { Branch } from "./read-branches";
import { runGit, runGitAlone } from "./run-git";

/** Whether the last fetch found something to pull into the current branch. */
export const canPull = ({ isCurrent, state }: Branch) => isCurrent && state !== null && state !== "gone" && state.behind > 0;

export type PullResult = { problem: string } | { hasNews: boolean };

/**
 * Fetches, and moves the current branch on to its remote one. Only if nothing has to be merged, so that it never leaves conflicts behind.
 * The signal ends the fetch, but not the change of the files. Returns null if it came before that.
 */
export async function pullBranch(root: string, branch: Branch, branches: readonly Branch[], signal: AbortSignal): Promise<PullResult | null> {
  const source = branches.find(({ name, isRemote }) => isRemote && name === branch.upstream);
  if (!source?.remote) return { problem: `git does not know which remote ${branch.upstream} belongs to.` };
  const problem = await fetchBranches(root, signal, source.remote);
  if (signal.aborted) return null;
  if (problem !== null) return { problem };

  const current = await runGit(["symbolic-ref", "--quiet", "HEAD"], root);
  if (signal.aborted) return null;
  if (current.output.trim() !== branch.ref) return { problem: `${branch.name} is no longer the current branch.` };
  const headOf = async () => (await runGit(["rev-parse", "HEAD"], root)).output;
  const before = await headOf();
  if (signal.aborted) return null;
  const merge = await runGitAlone(["merge", "--ff-only", "--no-overwrite-ignore", "--quiet", source.ref], root);
  if (merge.code === 0) return { hasNews: (await headOf()) !== before };
  if (/not possible to fast-forward|diverging branches/i.test(merge.errors)) {
    return { problem: `${branch.name} and ${branch.upstream} both have commits that the other one does not have. Merge or rebase them in a terminal.` };
  }
  return { problem: reasonText(merge.problem?.message ?? merge.errors) };
}
