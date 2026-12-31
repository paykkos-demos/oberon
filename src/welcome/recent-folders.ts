import fs from "node:fs";
import path from "node:path";
import { dataFolder } from "../shared/data-folder";

export const MAX_RECENT_FOLDERS = 10;

const recentFile = () => path.join(dataFolder(), "recent-folders.json");

/** Whether two paths are the same folder. Windows does not tell upper and lower case apart. */
export function isSameFolder(a: string, b: string, platform = process.platform): boolean {
  return platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
}

/** The folders that were opened last, the newest first. They may not exist anymore. */
export function readRecentFolders(): string[] {
  try {
    const { folders } = JSON.parse(fs.readFileSync(recentFile(), "utf8")) as { folders: unknown[] };
    return folders
      .filter((folder): folder is string => typeof folder === "string" && path.isAbsolute(folder))
      .slice(0, MAX_RECENT_FOLDERS);
  } catch {
    // There is no file before the first folder, and a broken one is replaced by the next folder.
    return [];
  }
}

/** Puts a folder at the top of the list. */
export function addRecentFolder(folder: string): void {
  const others = readRecentFolders().filter((each) => !isSameFolder(each, folder));
  const folders = [folder, ...others].slice(0, MAX_RECENT_FOLDERS);
  const file = recentFile();
  const newFile = `${file}.${process.pid}.tmp`;
  try {
    fs.mkdirSync(dataFolder(), { recursive: true });
    // Renaming replaces the file in one step, so another window never reads half of it.
    fs.writeFileSync(newFile, `${JSON.stringify({ folders }, null, 2)}\n`);
    fs.renameSync(newFile, file);
  } catch {
    // The list is only a help. A folder has to open without it too.
  }
}
