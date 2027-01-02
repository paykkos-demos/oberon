import { palette } from "../shared/theme";
import type { PushTarget } from "./push-branch";
import type { Branch } from "./read-branches";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** From the largest unit to the smallest. Each counts from twice its length, so that it does not get too coarse. */
const UNITS = [
  [365 * DAY, "y"],
  [30 * DAY, "mo"],
  [7 * DAY, "w"],
  [DAY, "d"],
  [HOUR, "h"],
  [MINUTE, "min"],
] as const;

/** How long ago something was, such as `3d ago`. */
export function ageText(date: Date, now = Date.now()): string {
  const age = now - date.getTime();
  const unit = UNITS.find(([length]) => age >= 2 * length) ?? UNITS.find(([length]) => age >= length);
  return unit ? `${Math.floor(age / unit[0])}${unit[1]} ago` : "now";
}

/** How many commits a branch has to push and to pull. Empty if it was never pushed, and null if there is nothing. `BRANCH_LEGEND` explains it. */
export function syncCounts({ isRemote, state }: Branch): { push: string | null; pull: string | null } {
  if (isRemote || state === "gone") return { push: null, pull: null };
  if (state === null) return { push: "", pull: null };
  const count = (commits: number) => (commits > 0 ? String(commits) : null);
  return { push: count(state.ahead), pull: count(state.behind) };
}

export const BRANCH_LEGEND = "↑ push  ↓ pull  with the number of commits  ! remote deleted  ago: last commit";

export const SIGN_COLOR = palette.gitModified;

const commits = (count: number) => `${count} ${count === 1 ? "commit" : "commits"}`;

function stateText({ isRemote, state, upstream }: Branch): string {
  if (isRemote) return "remote branch";
  if (state === null) return "never pushed";
  if (state === "gone") return `${upstream} was deleted`;
  const parts = [state.ahead > 0 ? `${commits(state.ahead)} not pushed` : "", state.behind > 0 ? `${commits(state.behind)} not pulled` : ""];
  return parts.filter((part) => part !== "").join(", ") || `same as ${upstream}`;
}

/** What a push does. */
export function pushText({ name, upstream, state }: Branch, target: PushTarget): string {
  const what = state !== null && state !== "gone" && upstream === target.name ? `${commits(state.ahead)} of ${name}` : name;
  return `Push ${what} to ${target.name}? ${target.isNew ? "This creates the remote branch. " : ""}Everybody with access to the remote can see it then.`;
}

/** What is deleted, and what is lost with it. */
export function deletionTexts(branch: Branch, ownCommits: number | "counting" | null): [question: string, loss: string] {
  const { name, isRemote, upstream, state } = branch;
  const question = isRemote
    ? `Delete ${name} on the remote? It is gone for everybody then. A local branch with this name stays.`
    : `Delete the local branch ${name}?${upstream !== null && state !== "gone" ? ` ${upstream} stays on the remote.` : ""}`;
  if (ownCommits === "counting") return [question, "Looking for commits that only this branch has…"];
  if (ownCommits === null) return [question, "git cannot tell whether other branches have its commits too. They may be lost."];
  if (ownCommits === 0) return [question, "All its commits are in other branches or tags too, so nothing is lost."];
  return [question, `${commits(ownCommits)} ${ownCommits === 1 ? "is" : "are"} only in this branch and will be lost. Oberon cannot undo this.`];
}

/** Everything about the selected branch, in two lines. */
export function branchDetails(branch: Branch): [name: string, rest: string] {
  const date = branch.lastCommit.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
  return [branch.name, `${branch.isCurrent ? "current branch, " : ""}${stateText(branch)}, last commit ${date}`];
}
