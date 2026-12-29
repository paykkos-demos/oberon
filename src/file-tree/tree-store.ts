import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { create } from "zustand";
import { isExcluded } from "./excluded-paths";

export interface TreeEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  depth: number;
  ignored: boolean;
}

export interface TreeSnapshot {
  root: string;
  entries: TreeEntry[];
  openPaths: ReadonlySet<string>;
}

export type TreeState = TreeSnapshot & {
  toggle: (dir: string) => void;
  openFolder: (dir: string) => void;
};

export let treeRoot: string = process.cwd();

function relativeToRoot(absolutePath: string): string {
  return path.relative(treeRoot, absolutePath).split(path.sep).join("/");
}

const openPaths = new Set<string>();

const contents = new Map<string, TreeEntry[]>();

const watchers = new Map<string, fs.FSWatcher>();

function listDirectory(dir: string): TreeEntry[] {
  let dirents: fs.Dirent[];
  try {
    dirents = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  const entries: TreeEntry[] = dirents.map((dirent) => ({
    name: dirent.name,
    path: path.join(dir, dirent.name),
    isDirectory: dirent.isDirectory(),
    depth: 0,
    ignored: false,
  }));

  entries.sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
    const x = a.name.toLowerCase();
    const y = b.name.toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  });

  return entries;
}

function loadDirectory(dir: string): TreeEntry[] {
  const children = listDirectory(dir);
  contents.set(dir, children);
  return children;
}

function ignoredPaths(paths: string[]): Set<string> {
  if (paths.length === 0) return new Set();

  const result = spawnSync("git", ["check-ignore", "--stdin"], {
    cwd: treeRoot,
    input: paths.join("\n"),
    encoding: "utf8",
  });

  if (result.status !== 0 || typeof result.stdout !== "string") return new Set();

  return new Set(result.stdout.split("\n").filter((line) => line.length > 0));
}

function snapshotOf(): TreeSnapshot {
  const entries: TreeEntry[] = [];

  const walk = (dir: string, depth: number): void => {
    const children = contents.get(dir) ?? [];
    for (const child of children) {
      if (isExcluded(relativeToRoot(child.path))) continue;
      entries.push({ ...child, depth });
      if (child.isDirectory && openPaths.has(child.path)) {
        walk(child.path, depth + 1);
      }
    }
  };

  walk(treeRoot, 0);

  const ignored = ignoredPaths(
    entries.map((entry) => entry.path),
  );
  return {
    root: treeRoot,
    entries: entries.map((entry) => ({
      ...entry,
      ignored: ignored.has(entry.path),
    })),
    openPaths: new Set(openPaths),
  };
}

let store: { setState: (partial: Partial<TreeState>) => void } | null = null;

function publish(): void {
  if (store) store.setState(snapshotOf());
}

function startWatching(dir: string): void {
  if (watchers.has(dir)) return;

  let watcher: fs.FSWatcher;
  try {
    watcher = fs.watch(dir, { persistent: false }, (_eventType, _filename) => {
      loadDirectory(dir);
      publish();
    });
  } catch {
    return;
  }

  watcher.on("close", () => {
    watchers.delete(dir);
  });

  watchers.set(dir, watcher);
}

function syncWatchers(): void {
  const wanted = new Set([treeRoot, ...openPaths]);

  for (const dir of [...watchers.keys()]) {
    if (!wanted.has(dir)) {
      const watcher = watchers.get(dir);
      if (watcher) watcher.close();
      watchers.delete(dir);
    }
  }
  for (const dir of wanted) {
    if (!contents.has(dir)) loadDirectory(dir);
    startWatching(dir);
  }
}

export const useTreeStore = create<TreeState>((set) => {
  store = { setState: set };

  loadDirectory(treeRoot);
  syncWatchers();

  return {
    ...snapshotOf(),
    toggle: (dir: string) => {
      if (openPaths.has(dir)) {
        openPaths.delete(dir);
      } else {
        openPaths.add(dir);
        loadDirectory(dir);
      }
      syncWatchers();
      set(snapshotOf());
    },
    openFolder: (dir: string) => {
      treeRoot = dir;
      openPaths.clear();
      contents.clear();
      syncWatchers();
      set(snapshotOf());
    },
  };
});

export function useDirectoryTree(): TreeState {
  const root = useTreeStore((s) => s.root);
  const entries = useTreeStore((s) => s.entries);
  const openPathsSet = useTreeStore((s) => s.openPaths);
  const toggle = useTreeStore((s) => s.toggle);
  const openFolder = useTreeStore((s) => s.openFolder);
  return { root, entries, openPaths: openPathsSet, toggle, openFolder };
}
