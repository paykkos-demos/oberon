import fs from "node:fs";

export class DirectoryWatchers {
  private readonly watchers = new Map<string, fs.FSWatcher>();

  constructor(private readonly onChange: (dir: string) => void) {}

  watchOnly(dirs: ReadonlySet<string>): void {
    for (const [dir, watcher] of [...this.watchers]) {
      if (dirs.has(dir)) continue;
      this.watchers.delete(dir);
      watcher.close();
    }
    for (const dir of dirs) this.watch(dir);
  }

  private watch(dir: string): void {
    if (this.watchers.has(dir)) return;
    try {
      const watcher = fs.watch(dir, { persistent: false }, () => this.onChange(dir));
      watcher.on("close", () => {
        if (this.watchers.get(dir) === watcher) this.watchers.delete(dir);
      });
      this.watchers.set(dir, watcher);
    } catch {
      return;
    }
  }
}
