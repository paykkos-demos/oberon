import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface BranchRepository {
  root: string;
  /** Another clone, which can push to the same remote. */
  other: string;
  /** Runs git, and fails if git does. */
  git: (...args: string[]) => string;
  gitIn: (folder: string, ...args: string[]) => string;
  write: (name: string, text: string) => void;
  branch: () => string;
  remove: () => void;
}

/**
 * A repository with a remote in another temporary folder. `main` is checked out, `feat/local` was never pushed and has other files,
 * and `feat/remote` is only on the remote.
 */
export function createBranchRepository(): BranchRepository {
  const top = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "oberon-branches-")));
  const root = path.join(top, "work");
  const other = path.join(top, "other");
  const gitIn = (folder: string, ...args: string[]) => {
    const settings = ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false"];
    const { status, stdout, stderr } = spawnSync("git", [...settings, ...args], { cwd: folder, encoding: "utf8" });
    if (status !== 0) throw new Error(`git ${args.join(" ")}: ${stderr}`);
    return stdout.trim();
  };
  const git = (...args: string[]) => gitIn(root, ...args);
  const write = (name: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), text);
  };
  const commit = (message: string) => {
    git("add", "-A");
    git("commit", "-qm", message);
  };

  gitIn(top, "init", "-q", "--bare", "-b", "main", "remote.git");
  gitIn(top, "init", "-q", "-b", "main", "work");
  git("remote", "add", "origin", path.join(top, "remote.git"));
  write("shared.ts", "const from = 'main';\n");
  write("same.ts", "const same = 1;\n");
  write("only-main/deep.ts", "export {};\n");
  commit("main");
  git("push", "-qu", "origin", "main");
  git("switch", "-qc", "feat/remote");
  write("remote.ts", "const remote = 1;\n");
  commit("remote");
  git("push", "-q", "origin", "feat/remote");
  git("switch", "-q", "main");
  git("branch", "-qD", "feat/remote");
  git("switch", "-qc", "feat/local");
  write("shared.ts", "const from = 'local';\n");
  write("local.ts", "const local = 1;\n");
  git("rm", "-rq", "only-main");
  commit("local");
  git("switch", "-q", "main");
  gitIn(top, "clone", "-q", "remote.git", "other");

  return { root, other, git, gitIn, write, branch: () => git("branch", "--show-current"), remove: () => fs.rmSync(top, { recursive: true, force: true }) };
}
