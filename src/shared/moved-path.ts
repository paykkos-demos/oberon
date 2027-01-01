import path from "node:path";

/** Whether a path is a file or folder itself, or somewhere in it. */
export const isInside = (file: string, folder: string) => file === folder || file.startsWith(folder + path.sep);

/** The path after `from` was renamed to `to`, also for everything in a renamed folder. */
export const movedPath = (file: string, from: string, to: string) =>
  isInside(file, from) ? to + file.slice(from.length) : file;
