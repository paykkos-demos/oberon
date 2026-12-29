import { create } from "zustand";
import { DirectoryWatchers } from "./directory-watchers";
import { readDirectory, type TreeEntry } from "./read-directory";
import { visibleEntries } from "./visible-entries";

export interface TreeState {
  root: string;
  entries: TreeEntry[];
  openPaths: ReadonlySet<string>;
  toggle: (dir: string) => void;
  openFolder: (dir: string) => void;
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
    openFolder: (dir) => {
      root = dir;
      openPaths.clear();
      contents.clear();
      loadAndWatchOpenFolders();
      set(snapshot());
    },
  };
});
