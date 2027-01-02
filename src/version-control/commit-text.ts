import { palette } from "../shared/theme";
import type { CommitInfo } from "./commit";

const files = (count: number) => `${count.toLocaleString("en")} ${count === 1 ? "file" : "files"}`;

/** What the commit would do, or why it is not possible. */
export function commitSummary(info: CommitInfo | null, isAmend: boolean): { text: string; color: string; isPossible: boolean } {
  const problem = (text: string) => ({ text, color: palette.gitModified, isPossible: false });
  const fine = (text: string) => ({ text, color: palette.textDim, isPossible: true });
  if (!info) return { text: "Reading…", color: palette.textDim, isPossible: false };
  const { branch, stagedCount, hasConflicts, mergeMessage } = info;
  if (hasConflicts) return problem("There are merge conflicts. Solve them, and add the files to Staged.");
  if (isAmend) return fine(stagedCount > 0 ? `Put ${files(stagedCount)} into the last commit of ${branch}.` : `Change the message of the last commit of ${branch}.`);
  if (mergeMessage !== null) return fine(`Finish the merge into ${branch}.`);
  if (stagedCount === 0) return problem("Nothing is in Staged. Add files with + first.");
  return fine(`Commit ${files(stagedCount)} to ${branch}.`);
}

export const PUSHED_WARNING = "The last commit is already pushed. After an amend, the branch can only be pushed with force, which Oberon never does.";
