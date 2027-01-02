import { reasonText } from "./git-status";
import type { Branch } from "./read-branches";
import { runGit, runGitAlone } from "./run-git";

/** The number of commits that are in no other branch or tag, or null if git cannot tell. Stashed changes do not count as a branch. */
export async function countOwnCommits(root: string, { ref }: Branch): Promise<number | null> {
  // `origin/HEAD` stands for a branch that may be this one.
  const others = ["refs/stash", "refs/remotes/*/HEAD", ref].map((each) => `--exclude=${each}`);
  const { code, output } = await runGit(["rev-list", "--count", ref, "--not", ...others, "--all"], root);
  return code === 0 ? Number(output) : null;
}

/**
 * Deletes a branch, a remote one for everybody. Returns why it failed, or null. If the branch has other commits than those the user was
 * told about, it stays.
 */
export async function deleteBranch(root: string, branch: Branch, signal?: AbortSignal): Promise<string | null> {
  const { ref, name, remote, localName, commit } = branch;
  if (branch.isRemote) {
    if (remote === null) return `git does not know which remote ${name} belongs to.`;
    const target = `refs/heads/${localName}`;
    // The lease makes the remote check the commit.
    const result = await runGitAlone(["push", "--quiet", `--force-with-lease=${target}:${commit}`, remote, `:${target}`], root, signal);
    if (result.code === 0) return null;
    if (/stale info/.test(result.errors)) return "The branch on the remote has changed, or is gone already. Fetch to see its newest state.";
    return reasonText(result.problem?.message ?? result.errors);
  }
  const now = await runGit(["rev-parse", "--verify", "--quiet", ref], root);
  if (now.output.trim() !== commit) return "The branch has changed meanwhile, or is gone already.";
  const { code, errors, problem } = await runGitAlone(["branch", "-D", "--", name], root, signal);
  return code === 0 ? null : reasonText(problem?.message ?? errors);
}
