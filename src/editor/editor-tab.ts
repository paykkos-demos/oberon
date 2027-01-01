import fs from "node:fs";
import path from "node:path";
import { languageOfFile } from "../highlighting/languages";
import { changeTabPath, type ChangeSource, type TabChanges } from "../changes/change-tab";
import { isPixelFile, type PictureSettings } from "../pictures/picture-files";
import type { UndoHistory } from "../shared/undo-history";
import { decodeText, type FileText } from "./file-text";

export interface EditorTab {
  /** Stays the same when the file is renamed, unlike the path. */
  id?: number;
  /** Different for each tab. In a tab with changes, it is no path on the disk. */
  path: string;
  name: string;
  filetype: string;
  content: string;
  /** The file as Oberon last read or wrote it, or null if there was none. Missing if it has no text, such as a photo. */
  disk?: FileText | null;
  /** Why saving would damage the file. */
  saveProblem?: string;
  /** Missing until the first edit. */
  history?: UndoHistory;
  /** How its picture is shown, if it has one. Missing until the user changes that. */
  picture?: PictureSettings;
  /** Only in a tab that shows the changes of a file. It has no text of its own, and is never unsaved. */
  changes?: TabChanges;
}

const NOT_READ = "Oberon could not read this file when it was opened, so its content would be lost.";
const NOT_UTF8 = "This file is not UTF-8 text, so saving it would damage it.";

function readFile(file: string): Pick<EditorTab, "disk" | "saveProblem"> {
  if (isPixelFile(file)) return {};
  try {
    const { isExact, ...disk } = decodeText(fs.readFileSync(file));
    return isExact ? { disk } : { disk, saveProblem: NOT_UTF8 };
  } catch (error) {
    const isMissing = (error as NodeJS.ErrnoException).code === "ENOENT";
    return isMissing ? { disk: null } : { disk: null, saveProblem: NOT_READ };
  }
}

const savedText = (tab: Pick<EditorTab, "disk">) => tab.disk?.text ?? "";

/** Whether the tab has changes that are not in its file. Going back to the saved text, such as with undo, ends that. */
export const isUnsaved = (tab: EditorTab) => tab.disk !== undefined && tab.content !== savedText(tab);

/** The tabs with the text of a file, without those that show changes. */
export const fileTabs = (tabs: readonly EditorTab[]) => tabs.filter((tab) => !tab.changes);

/** The path on the disk of the file that a tab is about. */
export const fileOfTab = (tab: EditorTab) => tab.changes?.file ?? tab.path;

let lastId = 0;

/** A tab for the changes of a file. They are read once it is shown. */
export function changeTab(source: ChangeSource): EditorTab {
  const name = path.basename(source.file);
  const changes = { ...source, diff: null };
  return { id: ++lastId, path: changeTabPath(source), name, filetype: languageOfFile(name), content: "", changes };
}

export function readTab(file: string): EditorTab {
  const name = path.basename(file);
  const filetype = languageOfFile(name);
  const read = readFile(file);
  return { id: ++lastId, path: file, name, filetype, content: savedText(read), ...read };
}
