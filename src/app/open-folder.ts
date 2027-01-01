import fs from "node:fs";
import path from "node:path";
import { useEditorStore } from "../editor/editor-store";
import { useDeleteStore } from "../file-tree/delete-store";
import { useInfoStore } from "../file-tree/info-store";
import { useNewItemStore } from "../file-tree/new-item-store";
import { useRenameStore } from "../file-tree/rename-store";
import { useTreeStore } from "../file-tree/tree-store";
import { pickFolder } from "../menus/folder-picker";
import { useErrorStore } from "../shared/error-store";
import { addRecentFolder } from "../welcome/recent-folders";
import { leaveFiles } from "./leave-files";
import { useViewStore } from "./view-store";

let isPicking = false;

/** Why a folder cannot be opened, or null. */
function folderProblem(folder: string): string | null {
  try {
    fs.opendirSync(folder).closeSync();
    return null;
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    if (code === "ENOENT" || code === "ENOTDIR") return `The folder ${folder} does not exist.`;
    if (code === "EACCES" || code === "EPERM") return `Oberon has no permission to read the folder ${folder}.`;
    return message;
  }
}

/** Opens a folder in the main view, without the tabs of the last one. If it cannot be read, everything stays as it is. */
export function openFolder(folder: string): void {
  const problem = folderProblem(folder);
  if (problem !== null) {
    useErrorStore.getState().showError({ label: "open folder", text: problem });
    return;
  }
  useEditorStore.getState().closeAll();
  useRenameStore.getState().close();
  useNewItemStore.getState().close();
  useDeleteStore.getState().close();
  useInfoStore.getState().close();
  useTreeStore.getState().openFolder(folder);
  addRecentFolder(folder);
  useViewStore.getState().navigate("code-tree");
}

/** Shows the system's dialog. Returns null if it is cancelled, already open, or missing, which a modal then says. */
export async function chooseFolder(): Promise<string | null> {
  // The keys still reach Oberon while the system's dialog is open.
  if (isPicking) return null;
  isPicking = true;
  try {
    const dir = await pickFolder();
    // The dialog of macOS ends a path with a slash.
    return dir === null ? null : path.resolve(dir);
  } catch (error) {
    useErrorStore.getState().showError({ label: "open folder", text: (error as Error).message });
    return null;
  } finally {
    isPicking = false;
  }
}

export async function openFolderFromPicker(): Promise<void> {
  const folder = await chooseFolder();
  if (folder !== null) leaveFiles("open folder", () => openFolder(folder));
}
