import { useEditorStore } from "../editor/editor-store";
import { useTreeStore } from "../file-tree/tree-store";
import { pickFolder } from "../menus/folder-picker";
import { useViewStore } from "./view-store";

let isPicking = false;

export async function openFolderFromPicker(): Promise<void> {
  // The keys still reach Oberon while the system's dialog is open.
  if (isPicking) return;
  isPicking = true;
  const dir = await pickFolder().finally(() => {
    isPicking = false;
  });
  if (dir === null) return;
  useEditorStore.getState().closeAll();
  useTreeStore.getState().openFolder(dir);
  useViewStore.getState().navigate("code-tree");
}
