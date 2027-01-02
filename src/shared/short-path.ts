import os from "node:os";
import path from "node:path";
import { isInside } from "./moved-path";

/** The path with `~` for the home folder. */
export function shortPath(folder: string, home = os.homedir()): string {
  const isInside = folder.startsWith(home) && ["/", "\\"].includes(folder[home.length]);
  return folder === home || isInside ? `~${folder.slice(home.length)}` : folder;
}

/** A row is one line, but a name can have line breaks outside of Windows. */
export const inOneLine = (text: string) => text.replace(/\p{Cc}/gu, "�");

/** A file for a list: its path in the open folder, or the whole one if it is somewhere else. */
export const listedPath = (file: string, root: string) => inOneLine(isInside(file, root) ? path.relative(root, file) : shortPath(file));
