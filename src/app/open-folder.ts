import { useEditorStore } from "../editor/editor-store";
import { useTreeStore } from "../file-tree/tree-store";
import { pickFolder } from "../menus/folder-picker";
import { useViewStore } from "./view-store";

export async function openFolderFromPicker(): Promise<void> {
  const dir = await pickFolder();
  if (dir === null) return;
  useEditorStore.getState().closeAll();
  useTreeStore.getState().openFolder(dir);
  useViewStore.getState().navigate("code-tree");
}
