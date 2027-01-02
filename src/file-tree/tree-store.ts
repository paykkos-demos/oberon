import fs from "node:fs";
import path from "node:path";
import { create } from "zustand";
import { isInside, movedPath } from "../shared/moved-path";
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
  /**
   * Opens the folders above a file and closes those that were only open for the last peek tab.
   * Returns false if the tree cannot show the file.
   */
  showFile: (file: string | null, isPeek: boolean) => boolean;
  /**
   * Runs a rename and keeps open folders open under their new path. `rename` returns why it failed, or null.
   * Nothing below the folder is watched meanwhile, because Windows refuses to rename a folder with a watcher in it.
   */
  rename: (from: string, to: string, rename: () => string | null) => string | null;
  /** Runs a deletion and forgets the folders that are gone. As for a rename, nothing in them is watched meanwhile. */
  remove: (items: readonly string[], remove: () => Promise<void>) => Promise<void>;
  /** Opens a folder for good, if it is closed, and reads it again without waiting for its watcher. */
  openAndRead: (dir: string) => void;
  /** Reads everything again after many changes at once, and forgets the folders that are gone. */
  refresh: () => void;
  /** Leaves the folders opened for the peek tab open for good. */
  keepPeekFolders: () => void;
}

export const useTreeStore = create<TreeState>((set) => {
  let root = process.cwd();
  const openPaths = new Set<string>([root]);
  const contents = new Map<string, TreeEntry[]>();
  /** The open folders that close together with the peek tab. */
  const peekFolders = new Set<string>();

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

  /** The root and the folders below it down to a file, with their contents read, or null if the tree cannot show it. */
  const foldersAbove = (file: string): string[] | null => {
    const names = path.relative(root, file).split(path.sep);
    if (names.some((_, i) => isExcluded(names.slice(0, i + 1).join("/")))) return null;
    const folders = [root];
    let dir = root;
    for (const name of names.slice(0, -1)) {
      const folder = contents.get(dir)?.find((entry) => entry.isDirectory && entry.name === name);
      if (!folder) return null;
      dir = folder.path;
      if (!openPaths.has(dir)) load(dir);
      folders.push(dir);
    }
    return contents.get(dir)?.some((entry) => entry.path === file) ? folders : null;
  };

  return {
    // Nothing is read before the user has chosen a folder, not even the current one.
    root,
    entries: [],
    openPaths: new Set(openPaths),
    toggle: (dir) => {
      peekFolders.delete(dir);
      if (openPaths.has(dir)) {
        openPaths.delete(dir);
      } else {
        openPaths.add(dir);
        load(dir);
      }
      loadAndWatchOpenFolders();
      set(snapshot());
    },
    showFile: (file, isPeek) => {
      const folders = file === null ? null : foldersAbove(file);
      const unneeded = [...peekFolders].filter((dir) => !folders?.includes(dir));
      const closed = (folders ?? []).filter((dir) => !openPaths.has(dir));
      for (const dir of unneeded) {
        openPaths.delete(dir);
        peekFolders.delete(dir);
      }
      for (const dir of closed) {
        openPaths.add(dir);
        peekFolders.add(dir);
      }
      if (!isPeek) peekFolders.clear();
      if (unneeded.length > 0 || closed.length > 0) {
        loadAndWatchOpenFolders();
        set(snapshot());
      }
      return folders !== null;
    },
    rename: (from, to, rename) => {
      watchers.watchOnly(new Set([root, ...openPaths].filter((dir) => !isInside(dir, from))));
      const problem = rename();
      if (problem === null) {
        for (const dirs of [openPaths, peekFolders]) {
          const moved = [...dirs].filter((dir) => !isInside(dir, to)).map((dir) => movedPath(dir, from, to));
          dirs.clear();
          for (const dir of moved) dirs.add(dir);
        }
        for (const dir of [...contents.keys()]) if (isInside(dir, from) || isInside(dir, to)) contents.delete(dir);
      }
      load(path.dirname(from));
      loadAndWatchOpenFolders();
      set(snapshot());
      return problem;
    },
    remove: async (items, remove) => {
      const isAffected = (dir: string) => items.some((item) => isInside(dir, item));
      watchers.watchOnly(new Set([root, ...openPaths].filter((dir) => !isAffected(dir))));
      await remove();
      for (const dir of [...contents.keys()]) if (isAffected(dir)) contents.delete(dir);
      for (const dir of [...openPaths].filter((each) => isAffected(each) && !fs.existsSync(each))) {
        openPaths.delete(dir);
        peekFolders.delete(dir);
      }
      for (const dir of new Set(items.map((item) => path.dirname(item)))) if (openPaths.has(dir)) load(dir);
      loadAndWatchOpenFolders();
      set(snapshot());
    },
    openAndRead: (dir) => {
      for (const folder of [...peekFolders]) if (isInside(dir, folder)) peekFolders.delete(folder);
      openPaths.add(dir);
      load(dir);
      loadAndWatchOpenFolders();
      set(snapshot());
    },
    refresh: () => {
      for (const dir of [...openPaths].filter((each) => each !== root && !fs.existsSync(each))) {
        openPaths.delete(dir);
        peekFolders.delete(dir);
      }
      // A folder that was deleted and created again needs a new watcher.
      watchers.watchOnly(new Set());
      contents.clear();
      loadAndWatchOpenFolders();
      set(snapshot());
    },
    keepPeekFolders: () => peekFolders.clear(),
    openFolder: (dir) => {
      root = dir;
      openPaths.clear();
      openPaths.add(root);
      peekFolders.clear();
      contents.clear();
      loadAndWatchOpenFolders();
      set(snapshot());
    },
  };
});
