import path from "node:path";
import { create } from "zustand";
import { DirectoryWatchers } from "./directory-watchers";
import { isExcluded } from "./excluded-paths";
import { readDirectory, type TreeEntry } from "./read-directory";
import { visibleEntries } from "./visible-entries";

export interface TreeState {
  root: string;
  entries: TreeEntry[];
  openPaths: ReadonlySet<string>;
  toggle: (dir: string) => void;
  openFolder: (dir: string) => void;
  /** Opens every folder above a file. Changes nothing and returns false if the tree cannot show the file. */
  openParents: (file: string) => boolean;
}

export const useTreeStore = create<TreeState>((set) => {
  let root = process.cwd();
  const openPaths = new Set<string>();
  const contents = new Map<string, TreeEntry[]>();

  const load = (dir: string) => contents.set(dir, readDirectory(dir));
  const snapshot = () => ({
    root,
    entries: visibleEntries(root, contents, openPaths),
    openPaths: new Set(openPaths),
  });

  const watchers = new DirectoryWatchers((dir) => {
    load(dir);
    set(snapshot());
  });

  const loadAndWatchOpenFolders = () => {
    const dirs = new Set([root, ...openPaths]);
    for (const dir of dirs) {
      if (!contents.has(dir)) load(dir);
    }
    watchers.watchOnly(dirs);
  };

  loadAndWatchOpenFolders();

  return {
    ...snapshot(),
    toggle: (dir) => {
      if (openPaths.has(dir)) {
        openPaths.delete(dir);
      } else {
        openPaths.add(dir);
        load(dir);
      }
      loadAndWatchOpenFolders();
      set(snapshot());
    },
    openParents: (file) => {
      const names = path.relative(root, file).split(path.sep);
      if (names.some((_, i) => isExcluded(names.slice(0, i + 1).join("/")))) return false;
      const closed: string[] = [];
      let dir = root;
      for (const name of names.slice(0, -1)) {
        const folder = contents.get(dir)?.find((entry) => entry.isDirectory && entry.name === name);
        if (!folder) return false;
        dir = folder.path;
        if (openPaths.has(dir)) continue;
        load(dir);
        closed.push(dir);
      }
      if (!contents.get(dir)?.some((entry) => entry.path === file)) return false;
      if (closed.length === 0) return true;
      for (const folder of closed) openPaths.add(folder);
      loadAndWatchOpenFolders();
      set(snapshot());
      return true;
    },
    openFolder: (dir) => {
      root = dir;
      openPaths.clear();
      contents.clear();
      loadAndWatchOpenFolders();
      set(snapshot());
    },
  };
});
