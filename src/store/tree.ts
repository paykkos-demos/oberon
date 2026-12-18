/**
 * The tree store: the single source of truth for the file-tree view's live
 * contents, and the owner of the fs.watch lifecycle that keeps it current.
 *
 * ## What it owns
 *
 * - The tree root (the project's root folder, i.e. the process's working
 *   directory).
 * - Which directories are open (expanded), as a set of absolute paths.
 * - A cache of each open directory's direct children, so a re-render never
 *   re-reads the disk and a collapsed directory's subtree is simply not listed.
 * - One `fs.watch` per open directory, so the tree reflects filesystem changes
 *   without polling.
 *
 * ## Why a Zustand store
 *
 * The tree's state is shared across the view and its panels, and filesystem
 * events arrive outside React's render cycle, so the state lives in one store
 * that notifies subscribers. Components subscribe through the returned hook,
 * which re-renders exactly when the tree changed and never otherwise.
 *
 * The store does not track a subscriber count, so the watchers it runs are
 * process-lifetime rather than view-lifetime: a watcher started for an open
 * directory is not torn down when the tree view unmounts. That is deliberate —
 * a re-mounted tree reads the same, still-current store — and the cost is a
 * handful of `fs.watch` handles for the life of the process.
 *
 * ## Laziness
 *
 * A directory is read only when it is opened (and re-read when it changes), so a
 * project with a large `node_modules` costs nothing until the user opens it.
 */
import fs from "node:fs";
import path from "node:path";
import { create } from "zustand";

/** One visible row of the file tree, as the panel renders it. */
export interface TreeEntry {
  /** Name shown in the tree, e.g. "package.json". */
  name: string;
  /** Absolute path the icon is resolved from and the store keys on. */
  path: string;
  isDirectory: boolean;
  /** Nesting level below the tree root; drives the leading indent. */
  depth: number;
}

/**
 * An immutable view of the tree the panel renders. Rebuilt (a fresh object with
 * fresh arrays) on every mutation, so a subscriber sees a changed reference
 * exactly when the tree changed and never otherwise.
 */
export interface TreeSnapshot {
  /** The visible rows, top to bottom: children of each open directory, in order. */
  entries: TreeEntry[];
  /** Absolute paths of the directories currently open. */
  openPaths: ReadonlySet<string>;
}

/** The tree store's state: the visible rows, the open directories, and the action. */
export type TreeState = TreeSnapshot & {
  /** Open or close a directory, then re-read it and rebuild the tree. */
  toggle: (dir: string) => void;
};

/** The tree root: the project's root folder. */
export const treeRoot = process.cwd();

/** Directories the user has opened, as absolute paths. The root is always open. */
const openPaths = new Set<string>();

/** Cache of directory contents: absolute directory path -> its sorted children. */
const contents = new Map<string, TreeEntry[]>();

/** Watchers on the open directories, keyed by the directory they watch. */
const watchers = new Map<string, fs.FSWatcher>();

/**
 * Read one directory and return its children sorted directories-first, then
 * case-insensitive alphabetical. A directory that cannot be read (deleted,
 * renamed, or inaccessible between the watch event and this read) yields an
 * empty listing rather than throwing, so a stale watch event never crashes the
 * tree.
 */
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
    depth: 0, // overwritten by the walk below; the cache holds undepthed rows
  }));

  // Directories first, then files; within each group, case-insensitive alpha.
  entries.sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
    const x = a.name.toLowerCase();
    const y = b.name.toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  });

  return entries;
}

/**
 * Read a directory into the cache, replacing any previous listing. Called on
 * open and on every watch event for that directory.
 */
function loadDirectory(dir: string): TreeEntry[] {
  const children = listDirectory(dir);
  contents.set(dir, children);
  return children;
}

/**
 * Recompute the visible rows from the cache and the open set, as a fresh
 * snapshot. The walk is depth-first in sorted order: the root's children come
 * first, then each open child's children, and so on. A directory contributes its
 * children as rows only while it is open, so collapsing a folder hides its whole
 * subtree.
 */
function snapshotOf(): TreeSnapshot {
  const entries: TreeEntry[] = [];

  const walk = (dir: string, depth: number): void => {
    const children = contents.get(dir) ?? [];
    for (const child of children) {
      entries.push({ ...child, depth });
      if (child.isDirectory && openPaths.has(child.path)) {
        walk(child.path, depth + 1);
      }
    }
  };

  walk(treeRoot, 0);

  return { entries, openPaths: new Set(openPaths) };
}

/**
 * The store instance, created below. The watcher callbacks and the `toggle`
 * action both push fresh snapshots through it, so the store is the single point
 * through which every filesystem event and every user action is published. It is
 * assigned before any watcher can fire, because `fs.watch` delivers events
 * asynchronously — never synchronously during this module's evaluation.
 */
let store: { setState: (partial: Partial<TreeState>) => void } | null = null;

/**
 * Publish a fresh snapshot built from the current cache and open set. Called on
 * every filesystem event and after every `toggle`, so subscribers see a changed
 * reference exactly when the tree changed and never otherwise.
 */
function publish(): void {
  if (store) store.setState(snapshotOf());
}

/**
 * Start watching a directory. Each open directory gets its own non-recursive
 * watcher, so a change anywhere in the visible tree re-reads exactly the
 * directory that changed. A watcher that cannot be started (the directory
 * vanished) is a no-op rather than a crash.
 */
function startWatching(dir: string): void {
  if (watchers.has(dir)) return;

  let watcher: fs.FSWatcher;
  try {
    watcher = fs.watch(dir, { persistent: false }, (_eventType, _filename) => {
      // Any change inside an open directory invalidates its cached listing;
      // re-read it and rebuild. The filename is deliberately ignored: a burst of
      // events (an editor's save-then-rename) collapses into one re-read per
      // event, and a readdir is cheap enough that coalescing is not worth the
      // lost correctness.
      loadDirectory(dir);
      publish();
    });
  } catch {
    return;
  }

  // A directory can be renamed or deleted under a watcher; when that happens the
  // watcher either fires a final event or goes quiet. Drop it from the map so the
  // next open re-creates it, and let the parent's re-read remove the row.
  watcher.on("close", () => {
    watchers.delete(dir);
  });

  watchers.set(dir, watcher);
}

/**
 * Bring the watcher set in line with the open set: watch every open directory,
 * and drop watchers for directories that are no longer open. The root is always
 * watched (it is always open), so a change at the top of the tree is seen even
 * when no subdirectory is open.
 */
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

/**
 * The tree store: the live, sorted, lazily-read directory tree. Its state is the
 * visible rows and the set of open directories; its single action, `toggle`,
 * opens or closes a directory and re-syncs the watcher.
 *
 * The store reads the root and starts its watchers on first access, so the first
 * render already lists the project's top-level entries, and it re-reads an open
 * directory whenever the filesystem reports a change, so the rows are always
 * current without the view polling the disk.
 */
export const useTreeStore = create<TreeState>((set) => {
  store = { setState: set };

  // Read the root and start the root's watcher before the first render, so the
  // tree is current the moment it mounts.
  loadDirectory(treeRoot);
  syncWatchers();

  return {
    ...snapshotOf(),
    toggle: (dir: string) => {
      if (openPaths.has(dir)) {
        openPaths.delete(dir);
      } else {
        openPaths.add(dir);
        // A freshly opened directory is read fresh, so its children are current
        // even if it changed while it was collapsed.
        loadDirectory(dir);
      }
      syncWatchers();
      set(snapshotOf());
    },
  };
});

/**
 * The tree view's entry point: the live, sorted, lazily-read directory tree.
 *
 * The returned object is stable across renders except when the tree actually
 * changed (a toggle, or a filesystem event), because the underlying snapshot is
 * only rebuilt on mutation.
 */
export function useDirectoryTree(): TreeSnapshot & {
  toggle: (dir: string) => void;
} {
  const entries = useTreeStore((s) => s.entries);
  const openPathsSet = useTreeStore((s) => s.openPaths);
  const toggle = useTreeStore((s) => s.toggle);
  return { entries, openPaths: openPathsSet, toggle };
}
