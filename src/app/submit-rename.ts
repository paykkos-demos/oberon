import path from "node:path";
import { moveTabs, tabInTheWay } from "../editor/move-tabs";
import { nameProblem } from "../file-tree/item-name";
import { renameOnDisk } from "../file-tree/rename-on-disk";
import { useRenameStore } from "../file-tree/rename-store";
import { useSelectionStore } from "../file-tree/selection-store";
import { useTreeStore } from "../file-tree/tree-store";

/** Renames the item of the open modal on disk. The tree and the open tabs follow. If it fails, the modal says why. */
export function submitRename(): void {
  const { target, name, fail, close } = useRenameStore.getState();
  if (!target) return;
  const from = target.path;
  const to = path.join(path.dirname(from), name);
  const problem = nameProblem(name);
  if (problem !== null) return fail(problem);
  const tab = tabInTheWay(from, to);
  if (tab !== null) return fail(`The tab ${tab} is still open for a file with this path. Close it first.`);

  const failure = useTreeStore.getState().rename(from, to, () => renameOnDisk(from, to));
  if (failure !== null) return fail(failure);
  moveTabs(from, to);
  useSelectionStore.getState().reveal(to);
  close();
}
