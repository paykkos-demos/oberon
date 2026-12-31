import os from "node:os";

/** The path with `~` for the home folder. */
export function shortPath(folder: string, home = os.homedir()): string {
  const isInside = folder.startsWith(home) && ["/", "\\"].includes(folder[home.length]);
  return folder === home || isInside ? `~${folder.slice(home.length)}` : folder;
}
