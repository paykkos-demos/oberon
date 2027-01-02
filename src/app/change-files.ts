import { unsavedPaths } from "../editor/save-tabs";
import { moveToTrash, trashName } from "../file-tree/trash";
import { useTreeStore } from "../file-tree/tree-store";
import { useErrorStore } from "../shared/error-store";
import { restoreFiles, stageChanges, targetsOf, unstageChanges, type ChangeAction } from "../version-control/change-actions";
import { pathOfChange } from "../version-control/change-of-file";
import { readGitStatus } from "../version-control/git-status";
import type { FileChange } from "../version-control/parse-status";
import { NO_REVERT, useRevertStore } from "../version-control/revert-store";
import { followBranch } from "./follow-branch";
import { exists } from "./submit-delete";

const openRoot = () => useTreeStore.getState().root;
const showError = (label: string, text: string, paths?: readonly string[]) => useErrorStore.getState().showError({ label, text, paths });

/** One after the other, because git cannot change the same repository twice at once. */
let last: Promise<void> = Promise.resolve();

/** Resolves once everything that was pressed so far is done. */
export const changeActionsDone = () => last;

/** What a button in the list of changes does. The list follows by itself. */
export function runChangeAction(action: ChangeAction, changes: readonly FileChange[]): void {
  const root = openRoot();
  if (action === "revert") {
    const paths = unsavedPaths(changes.map(({ path }) => pathOfChange(root, path)));
    if (paths.length > 0) showError("cannot revert", "These files have changes that are not saved. Save or undo them first.", paths);
    else useRevertStore.setState({ changes, isReverting: false });
    return;
  }
  last = last.then(async () => {
    const problem = await (action === "add" ? stageChanges : unstageChanges)(root, changes);
    if (problem !== null) showError(action === "add" ? "not added" : "still staged", problem);
  });
}

export const closeRevert = () => useRevertStore.setState(NO_REVERT);

/** Files that git does not know go to the trash, because nothing could bring them back. */
async function revert(root: string, asked: readonly FileChange[]): Promise<string | null> {
  const status = await readGitStatus(root);
  if (status.error !== null) return status.error;
  // Only what is still as the user saw it. A new file can have been added since, for example.
  const changes = targetsOf("revert", "unstaged", status.unstaged).filter((now) => asked.some(({ path, kind }) => path === now.path && kind === now.kind));
  const problem = await restoreFiles(root, changes.filter(({ kind }) => kind !== "untracked"));
  const added = changes.filter(({ kind }) => kind === "untracked").map(({ path }) => pathOfChange(root, path));
  if (added.length === 0) return problem;
  const reason = await moveToTrash(added).catch((error: Error) => error.message);
  // Only the disk tells what is gone.
  const left = added.filter(exists).length;
  return problem ?? (left === 0 ? null : `${left} of ${added.length} new files are still there. ${reason ?? `The system did not move them to the ${trashName()}.`}`);
}

export async function confirmRevert(): Promise<void> {
  const { changes, isReverting } = useRevertStore.getState();
  if (changes.length === 0 || isReverting) return;
  useRevertStore.setState({ isReverting: true });
  await last;
  const problem = await revert(openRoot(), changes);
  // Also after a failure, which can have changed some files.
  followBranch();
  closeRevert();
  if (problem !== null) showError("revert failed", problem);
}
