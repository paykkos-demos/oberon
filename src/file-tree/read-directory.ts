import fs from "node:fs";
import path from "node:path";

export interface TreeEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  depth: number;
  ignored: boolean;
}

type Sortable = Pick<TreeEntry, "name" | "isDirectory">;

export function foldersFirstThenName(a: Sortable, b: Sortable): number {
  if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
  const x = a.name.toLowerCase();
  const y = b.name.toLowerCase();
  return x < y ? -1 : x > y ? 1 : 0;
}

export function readDirectory(dir: string): TreeEntry[] {
  let dirents: fs.Dirent[];
  try {
    dirents = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return dirents
    .map((dirent) => ({
      name: dirent.name,
      path: path.join(dir, dirent.name),
      isDirectory: dirent.isDirectory(),
      depth: 0,
      ignored: false,
    }))
    .sort(foldersFirstThenName);
}
