/**
 * The directory tree store: the single source of truth for the file-tree view's
 * live contents.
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
 * ## Why a module-level store
 *
 * Filesystem events arrive outside React's render cycle, so the tree state lives
 * in a module-level store that notifies subscribers — the same shape
 * `repaint.ts` uses for the repaint token. Components subscribe through
 * `useDirectoryTree()`, which wraps the store in `useSyncExternalStore`.
 *
 * ## Laziness
 *
 * A directory is read only when it is opened (and re-read when it changes), so a
 * project with a large `node_modules` costs nothing until the user opens it.
 *
 * ## Watcher lifetime
 *
 * Watchers exist only while something is listening. The store tracks how many
 * subscribers it has; when the count falls to zero (the tree view unmounted) it
 * closes every watcher, and when a subscriber attaches again it re-reads the
 * open directories first, so a re-mounted tree is never a stale one.
 */
import fs from "node:fs";
import path from "node:path";
import { useSyncExternalStore } from "react";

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
 * fresh arrays) on every mutation, so `useSyncExternalStore` sees a changed
 * reference exactly when the tree changed and never otherwise.
 */
export interface TreeSnapshot {
  /** The visible rows, top to bottom: children of each open directory, in order. */
  entries: TreeEntry[];
  /** Absolute paths of the directories currently open. */
  openPaths: ReadonlySet<string>;
}

/** The tree root: the project's root folder. */
const ROOT = process.cwd();

/** Directories the user has opened, as absolute paths. The root is always open. */
const openPaths = new Set<string>();

/** Cache of directory contents: absolute directory path -> its sorted children. */
const contents = new Map<string, TreeEntry[]>();

/** Watchers on the open directories, keyed by the directory they watch. */
const watchers = new Map<string, fs.FSWatcher>();

/** Listeners notified on each mutation; each is a component's re-render trigger. */
const listeners = new Set<() => void>();

/** The snapshot the panel reads. Rebuilt on every mutation, stable otherwise. */
let snapshot: TreeSnapshot = { entries: [], openPaths: new Set() };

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
function loadDirectory(dir: string): void {
  contents.set(dir, listDirectory(dir));
}

/**
 * Recompute the visible rows from the cache and the open set, then hand the new
 * snapshot to every subscriber.
 *
 * The walk is depth-first in sorted order: the root's children come first, then
 * each open child's children, and so on. A directory contributes its children as
 * rows only while it is open, so collapsing a folder hides its whole subtree.
 */
function rebuild(): void {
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

  walk(ROOT, 0);

  snapshot = { entries, openPaths: new Set(openPaths) };
  for (const listener of listeners) {
    listener();
  }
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
      rebuild();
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

/** Stop watching a directory, e.g. when the last subscriber leaves. */
function stopWatching(dir: string): void {
  const watcher = watchers.get(dir);
  if (!watcher) return;
  watcher.close();
  watchers.delete(dir);
}

/** Close every watcher, e.g. when the last subscriber leaves the store. */
function stopAllWatchers(): void {
  for (const dir of [...watchers.keys()]) {
    stopWatching(dir);
  }
}

/**
 * Bring the watcher set in line with the open set: watch every open directory,
 * and drop watchers for directories that are no longer open. The root is always
 * watched (it is always open), so a change at the top of the tree is seen even
 * when no subdirectory is open.
 */
function syncWatchers(): void {
  const wanted = new Set([ROOT, ...openPaths]);

  for (const dir of [...watchers.keys()]) {
    if (!wanted.has(dir)) stopWatching(dir);
  }
  for (const dir of wanted) {
    if (!contents.has(dir)) loadDirectory(dir);
    startWatching(dir);
  }
}

/**
 * Re-read every open directory from disk and rebuild the snapshot. Called when a
 * subscriber attaches, so a re-mounted tree never renders rows the filesystem
 * has already moved past.
 */
function refreshOpenDirectories(): void {
  loadDirectory(ROOT);
  for (const dir of openPaths) {
    loadDirectory(dir);
  }
}

/** Open or close a directory, then re-sync its watcher and rebuild the tree. */
function toggle(dir: string): void {
  if (openPaths.has(dir)) {
    openPaths.delete(dir);
  } else {
    openPaths.add(dir);
    // A freshly opened directory is read fresh, so its children are current even
    // if it changed while it was collapsed.
    loadDirectory(dir);
  }
  syncWatchers();
  rebuild();
}

/**
 * Subscribe to tree mutations. Returns an unsubscribe function, suitable for
 * passing straight to `useSyncExternalStore`.
 *
 * The first subscriber to attach re-reads the open directories, so the snapshot
 * it first sees is current; the last subscriber to leave closes every watcher,
 * so no `fs.watch` handle outlives the tree that was watching it.
 */
function subscribe(listener: () => void): () => void {
  const firstSubscriber = listeners.size === 0;
  listeners.add(listener);
  if (firstSubscriber) {
    refreshOpenDirectories();
    rebuild();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      stopAllWatchers();
    }
  };
}

/** The current snapshot. Stable between mutations, so React never re-renders on
 *  an unchanged tree. */
function getSnapshot(): TreeSnapshot {
  return snapshot;
}

/**
 * The tree view's entry point: the live, sorted, lazily-read directory tree.
 *
 * The returned object is stable across renders except when the tree actually
 * changed (a toggle, or a filesystem event), because the underlying snapshot is
 * only rebuilt on mutation.
 */
export function useDirectoryTree(): {
  entries: TreeEntry[];
  openPaths: ReadonlySet<string>;
  toggle: (dir: string) => void;
} {
  // Read the snapshot through the hook's return value, not the module variable:
  // `useSyncExternalStore` hands back the exact snapshot it validated, so the rows
  // rendered are the ones the store last committed. (The two are the same object
  // here, but going through the return value is the tearing-free contract.)
  const snap = useSyncExternalStore(subscribe, getSnapshot);
  return {
    entries: snap.entries,
    openPaths: snap.openPaths,
    toggle,
  };
}

export { ROOT as treeRoot };
