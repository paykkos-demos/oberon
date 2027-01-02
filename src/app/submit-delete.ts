import fs from "node:fs";
import { closeTabsIn } from "../editor/close-tabs";
import { useDeleteStore } from "../file-tree/delete-store";
import { moveToTrash, trashName } from "../file-tree/trash";
import { useTreeStore } from "../file-tree/tree-store";

export const exists = (file: string) => {
  try {
    return fs.lstatSync(file, { throwIfNoEntry: false }) !== undefined;
  } catch {
    // Better to say that something is left than that it is gone.
    return true;
  }
};

/** Moves the items of the open modal to the trash. If some are left, the modal stays open with them and says why. */
export async function submitDelete(): Promise<void> {
  const { targets, root, isListed, isDeleting, start, ask, close } = useDeleteStore.getState();
  if (targets.length === 0 || !isListed || isDeleting) return;
  start();
  let reason: string | null = null;
  await useTreeStore.getState().remove(targets, async () => {
    reason = await moveToTrash(targets.filter(exists)).catch((error: Error) => error.message);
  });
  // Only the disk tells what is gone.
  const left = targets.filter(exists);
  closeTabsIn(targets.filter((file) => !left.includes(file)));
  if (left.length === 0) return close();
  const what = left.length === targets.length ? "Nothing was deleted." : `${left.length} of ${targets.length} selected items are still there.`;
  await ask(left, root, `${what} ${reason ?? `The system did not move them to the ${trashName()}.`}`);
}
