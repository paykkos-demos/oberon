import path from "node:path";
import { tabAt } from "../editor/move-tabs";
import { createOnDisk } from "../file-tree/create-on-disk";
import { nameProblem } from "../file-tree/item-name";
import { useNewItemStore } from "../file-tree/new-item-store";
import { useSelectionStore } from "../file-tree/selection-store";
import { useTreeStore } from "../file-tree/tree-store";

/** Creates the item of the open modal on disk, and selects it in the tree. If it fails, the modal says why. */
export function submitNewItem(): void {
  const { target, name, fail, close } = useNewItemStore.getState();
  if (!target) return;
  const problem = nameProblem(name);
  if (problem !== null) return fail(problem);
  const file = path.join(target.folder, name);
  const tab = tabAt(file);
  if (tab !== null) return fail(`The tab ${tab} is still open for a file with this path. Close it first.`);

  const failure = createOnDisk(file, target.isDirectory);
  if (failure !== null) return fail(failure);
  useTreeStore.getState().openAndRead(target.folder);
  useSelectionStore.getState().reveal(file);
  close();
}
