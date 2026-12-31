import os from "node:os";
import path from "node:path";

/** Where installers put opencode. An app that is not started from a shell does not have these in its `PATH`. */
const INSTALL_FOLDERS = [
  path.join(os.homedir(), ".opencode/bin"),
  path.join(os.homedir(), ".local/bin"),
  path.join(os.homedir(), ".bun/bin"),
  "/opt/homebrew/bin",
  "/usr/local/bin",
];

/** The folders to look in: those from `PATH` first. */
export function programFolders(installFolders: readonly string[] = INSTALL_FOLDERS): string {
  return [process.env.PATH ?? "", ...installFolders].join(path.delimiter);
}

export function findOpencode(folders = programFolders()): string | null {
  return Bun.which("opencode", { PATH: folders });
}
