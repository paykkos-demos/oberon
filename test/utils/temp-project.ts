import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** Create a git repository with a few files in a temporary folder. */
export function createTempProject(): string {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "oberon-project-")));
  const files: Record<string, string> = {
    ".gitignore": "ignored.log\n",
    "ignored.log": "x",
    "README.md": "# Title\n\nSome **bold** text.\n",
    "b.ts": "const b = 1;\n",
    "Zeta/z.txt": "z",
    "alpha/inner/deep.ts": "export {};\n",
    "alpha/one.ts": "const one = 1;\n",
  };
  for (const [name, content] of Object.entries(files)) {
    const full = path.join(root, name);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
  spawnSync("git", ["init", "-q"], { cwd: root });
  return root;
}
