import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** Replaces system commands with shell scripts until `restore` is called. */
export function fakeCommands(names: string[], script: string): { folder: string; restore: () => void } {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "oberon-commands-"));
  for (const name of names) fs.writeFileSync(path.join(folder, name), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
  const originalPath = process.env.PATH;
  process.env.PATH = `${folder}${path.delimiter}${originalPath}`;
  return {
    folder,
    restore: () => {
      process.env.PATH = originalPath;
      fs.rmSync(folder, { recursive: true, force: true });
    },
  };
}
