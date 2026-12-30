import fs from "node:fs";

/**
 * Reports every change below a folder. Linux has no watcher for a whole folder tree: it would need
 * one per folder, also for those in `node_modules`. There this does nothing.
 */
export function watchFolder(root: string, onChange: () => void): () => void {
  if (process.platform === "linux") return () => {};
  try {
    const watcher = fs.watch(root, { persistent: false, recursive: true }, onChange);
    watcher.on("error", () => watcher.close());
    return () => watcher.close();
  } catch {
    return () => {};
  }
}
