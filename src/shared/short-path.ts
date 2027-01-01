import os from "node:os";

/** The path with `~` for the home folder. */
export function shortPath(folder: string, home = os.homedir()): string {
  const isInside = folder.startsWith(home) && ["/", "\\"].includes(folder[home.length]);
  return folder === home || isInside ? `~${folder.slice(home.length)}` : folder;
}

/** A row is one line, but a name can have line breaks outside of Windows. */
export const inOneLine = (text: string) => text.replace(/\p{Cc}/gu, "�");
