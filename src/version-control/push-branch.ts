import { explainRemoteProblem } from "./fetch-branches";
import type { Branch } from "./read-branches";
import { runGit, runGitAlone } from "./run-git";

export interface PushTarget {
  remote: string;
  /** The name of the remote branch, such as `origin/main`. */
  name: string;
  isNew: boolean;
}

/**
 * Where a branch is pushed to, or null if it has nothing to push. That is always a remote branch of the same name: one that started from
 * `origin/main` has that as its upstream, but does not belong there.
 */
export function pushTarget(branch: Branch, branches: readonly Branch[], remotes: readonly string[]): PushTarget | null {
  const { name, upstream, state } = branch;
  if (branch.isRemote || state === "gone") return null;
  const source = branches.find((each) => each.isRemote && each.name === upstream);
  const remote = source?.remote ?? (remotes.includes("origin") ? "origin" : remotes[0]);
  if (remote === undefined) return null;
  const target = `${remote}/${name}`;
  // The remote refuses a branch that lacks some of its commits. Those have to be pulled first.
  if (state !== null && (state.ahead === 0 || (target === upstream && state.behind > 0))) return null;
  return { remote, name: target, isNew: !branches.some((each) => each.isRemote && each.name === target) };
}

/** Pushes a branch, and never forces it. Returns why it failed, or null. */
export async function pushBranch(root: string, { ref, name, commit }: Branch, target: PushTarget, signal: AbortSignal): Promise<string | null> {
  const now = await runGit(["rev-parse", "--verify", "--quiet", ref], root);
  if (now.output.trim() !== commit) return "The branch has changed meanwhile, or is gone. Look at it again, and then push.";
  const { code, errors, problem } = await runGitAlone(["push", "--quiet", "--set-upstream", target.remote, `${ref}:refs/heads/${name}`], root, signal);
  if (code === 0) return null;
  if (/\((fetch first|non-fast-forward)\)/.test(errors)) return `${target.name} has commits that ${name} does not have. Pull them first.`;
  return explainRemoteProblem(problem?.message ?? errors);
}
