import fs from "node:fs";
import path from "node:path";

/** What is in a folder, at any depth. */
export interface FolderSize {
  bytes: number;
  /** Everything that is not a folder, also links. */
  files: number;
  folders: number;
  /** Folders and files that the system did not let Oberon read, so they are missing in `bytes`. */
  unreadable: number;
}

export const EMPTY_FOLDER: FolderSize = { bytes: 0, files: 0, folders: 0, unreadable: 0 };

const REPORT_MS = 100;

/**
 * Adds up everything in a folder, as it is on disk, also what the tree hides. Links are not followed. Reports the sum from time
 * to time, because a folder can have a hundred thousand files. Stops early with the signal.
 */
export async function folderSize(folder: string, signal: AbortSignal, report: (size: FolderSize) => void): Promise<FolderSize> {
  const size = { ...EMPTY_FOLDER };
  const waiting = [folder];
  let reportedAt = Date.now();

  while (waiting.length > 0 && !signal.aborted) {
    const dir = waiting.pop()!;
    const entries = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => null);
    if (!entries) size.unreadable++;
    const files: string[] = [];
    for (const entry of entries ?? []) {
      const file = path.join(dir, entry.name);
      (entry.isDirectory() ? waiting : files).push(file);
    }
    size.folders += (entries?.length ?? 0) - files.length;
    const stats = await Promise.all(files.map((file) => fs.promises.lstat(file).catch(() => null)));
    size.files += files.length;
    for (const each of stats) {
      if (each) size.bytes += each.size;
      else size.unreadable++;
    }
    if (Date.now() - reportedAt < REPORT_MS || signal.aborted) continue;
    report({ ...size });
    reportedAt = Date.now();
  }
  return size;
}
