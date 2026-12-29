import path from "node:path";
import { isExcluded } from "./excluded-paths";
import { gitIgnoredPaths } from "./git-ignored";
import type { TreeEntry } from "./read-directory";

export function visibleEntries(
  root: string,
  contents: ReadonlyMap<string, TreeEntry[]>,
  openPaths: ReadonlySet<string>,
): TreeEntry[] {
  const entries: TreeEntry[] = [];

  const addChildren = (dir: string, depth: number): void => {
    for (const child of contents.get(dir) ?? []) {
      const relativePath = path.relative(root, child.path).split(path.sep).join("/");
      if (isExcluded(relativePath)) continue;
      entries.push({ ...child, depth });
      if (child.isDirectory && openPaths.has(child.path)) addChildren(child.path, depth + 1);
    }
  };
  addChildren(root, 0);

  const ignored = gitIgnoredPaths(root, entries.map((entry) => entry.path));
  return entries.map((entry) => ({ ...entry, ignored: ignored.has(entry.path) }));
}
