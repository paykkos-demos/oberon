/**
 * The directory-tree adapter: the public face of the tree store.
 *
 * All tree state — which directories are open, what each contains, and the
 * `fs.watch` lifecycle that keeps it current — lives in the Zustand store
 * (`src/store/tree.ts`). This module is a thin adapter that re-exports the
 * store's public API, so existing consumers (the verify harness, the panels)
 * keep importing from the same path they always have.
 *
 * ## What the store owns
 *
 * - The tree root (the workspace folder), which "Open Folder" can replace: the
 *   root starts as the process's working directory, and the `openFolder` action
 *   points the tree at a new folder.
 * - Which directories are open (expanded), as a set of absolute paths.
 * - A cache of each open directory's direct children, so a re-render never
 *   re-reads the disk and a collapsed directory's subtree is simply not listed.
 * - One `fs.watch` per open directory, so the tree reflects filesystem changes
 *   without polling.
 * - Which of the listed entries the exclusion rules hide (`files.exclude` in
 *   the config) and which the repo's ignore rules match (via `git
 *   check-ignore`), so hidden entries never appear and ignored ones are dimmed.
 *
 * ## Laziness
 *
 * A directory is read only when it is opened (and re-read when it changes), so a
 * project with a large `node_modules` costs nothing until the user opens it.
 *
 * ## Watcher lifetime
 *
 * The store does not track a subscriber count, so the watchers it runs are
 * process-lifetime rather than view-lifetime: a watcher started for an open
 * directory is not torn down when the tree view unmounts. A re-mounted tree
 * reads the same, still-current store.
 */
export { treeRoot, useDirectoryTree } from "../store/tree";
export type { TreeEntry, TreeSnapshot } from "../store/tree";