import fs from "node:fs";
import path from "node:path";
import { languageOfFile } from "../highlighting/languages";
import { isPixelFile, type PictureSettings } from "../pictures/picture-files";
import type { UndoHistory } from "../shared/undo-history";
import { decodeText, type FileText } from "./file-text";

export interface EditorTab {
  /** Stays the same when the file is renamed, unlike the path. */
  id?: number;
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

let lastId = 0;

export function readTab(file: string): EditorTab {
  const name = path.basename(file);
  const filetype = languageOfFile(name);
  const read = readFile(file);
  return { id: ++lastId, path: file, name, filetype, content: savedText(read), ...read };
}
