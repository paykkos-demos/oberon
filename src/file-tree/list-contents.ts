import fs from "node:fs";
import path from "node:path";
import { foldersFirstThenName } from "./read-directory";

/** The items, and everything in them, one path in each row. */
export interface ContentList {
  rows: readonly string[];
  /** The cells that the longest row needs. */
  width: number;
}

const REPORT_MS = 100;

/** A row is one line, but a name can have line breaks outside of Windows. */
const inOneLine = (text: string) => text.replace(/\p{Cc}/gu, "�");

/**
 * Lists items and the contents of folders, as they are on disk, also what the tree hides. Links are not followed. Reports the
 * rows that are there from time to time, because a folder can have a hundred thousand files. Stops early with the signal.
 */
export async function listContents(
  items: readonly string[],
  root: string,
  signal: AbortSignal,
  report: (list: ContentList) => void,
): Promise<ContentList> {
  const rows: string[] = [];
  let width = 0;
  let reportedAt = Date.now();

  const add = (file: string, suffix: string) => {
    const row = inOneLine(path.relative(root, file)) + suffix;
    rows.push(row);
    width = Math.max(width, Bun.stringWidth(row));
  };

  const addFolder = async (dir: string): Promise<void> => {
    const entries = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => null);
    add(dir, entries ? path.sep : `${path.sep} (cannot be read)`);
    const sorted = (entries ?? [])
      .map((entry) => ({ name: entry.name, isDirectory: entry.isDirectory() }))
      .sort(foldersFirstThenName);
    for (const { name, isDirectory } of sorted) {
      if (signal.aborted) return;
      if (isDirectory) await addFolder(path.join(dir, name));
      else add(path.join(dir, name), "");
    }
    if (Date.now() - reportedAt < REPORT_MS || signal.aborted) return;
    report({ rows: [...rows], width });
    reportedAt = Date.now();
  };

  for (const item of items) {
    if (signal.aborted) break;
    const stats = fs.lstatSync(item, { throwIfNoEntry: false });
    if (stats?.isDirectory()) await addFolder(item);
    else if (stats) add(item, "");
  }
  return { rows, width };
}
