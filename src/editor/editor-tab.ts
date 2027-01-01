import fs from "node:fs";
import path from "node:path";
import { languageOfFile } from "../highlighting/languages";
import type { UndoHistory } from "../shared/undo-history";

export interface EditorTab {
  /** Stays the same when the file is renamed, unlike the path. */
  id?: number;
  path: string;
  name: string;
  filetype: string;
  content: string;
  /** Missing until the first edit. */
  history?: UndoHistory;
}

/** Reads the text the way the text element returns it: with plain line breaks and no byte order mark. */
function readText(file: string): string {
  try {
    return fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  } catch {
    return "";
  }
}

let lastId = 0;

export function readTab(file: string): EditorTab {
  const name = path.basename(file);
  const filetype = languageOfFile(name);
  return { id: ++lastId, path: file, name, filetype, content: readText(file) };
}
