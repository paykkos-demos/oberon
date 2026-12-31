import os from "node:os";
import path from "node:path";
import { primaryKeyName } from "../shared/primary-modifier";
import { shortPath } from "../shared/short-path";
import { isSameFolder } from "./recent-folders";

export const CHOOSE_ID = "choose";
const MAX_SHOWN_RECENT = 5;

export interface FolderEntry {
  id: string;
  label: string;
  /** The path of the folder, or the key command. */
  detail: string;
  /** The folder to open, or null as long as none was chosen in the dialog. */
  folder: string | null;
}

/** The current folder, the one from the system's dialog, and then the recent ones. */
export function folderEntries(
  current: string,
  chosen: string | null,
  recent: string[],
  home = os.homedir(),
): FolderEntry[] {
  return [
    { id: "current", label: "Current folder", detail: shortPath(current, home), folder: current },
    {
      id: CHOOSE_ID,
      label: "Choose folder",
      detail: chosen === null ? `${primaryKeyName()}+O` : shortPath(chosen, home),
      folder: chosen,
    },
    ...recent
      // The current folder has its own entry.
      .filter((folder) => !isSameFolder(folder, current))
      .slice(0, MAX_SHOWN_RECENT)
      .map((folder) => ({
        id: folder,
        label: path.basename(folder) || folder,
        detail: shortPath(folder, home),
        folder,
      })),
  ];
}
