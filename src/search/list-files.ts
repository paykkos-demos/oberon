import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { isExcluded } from "../file-tree/excluded-paths";
import { foldersFirstThenName } from "../file-tree/read-directory";
import type { FilePatterns } from "./file-patterns";

export interface ListedFile {
  path: string;
  name: string;
  /** The folder inside the open one, with "/" between names. Empty for the open folder itself. */
  folder: string;
}

const SKIPPED_FOLDERS = new Set(["node_modules", "bower_components"]);
const MAX_GIT_OUTPUT = 256 * 1024 * 1024;

/** What git ignores, as paths inside the open folder. Of an ignored folder, only the folder itself. */
function ignoredPaths(root: string): Set<string> {
  const args = ["ls-files", "--others", "--ignored", "--exclude-standard", "--directory", "-z"];
  const { status, stdout } = spawnSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: MAX_GIT_OUTPUT });
  return new Set(status === 0 ? stdout.split("\0").map((each) => each.replace(/\/$/, "")) : []);
}

function readFolder(folder: string) {
  try {
    return fs
      .readdirSync(folder, { withFileTypes: true })
      // Links are not followed: they may lead in circles, or to files that are listed anyway.
      .filter((each) => each.isDirectory() || each.isFile())
      .map((each) => ({ name: each.name, isDirectory: each.isDirectory() }))
      .sort(foldersFirstThenName);
  } catch {
    return [];
  }
}

/**
 * The files to search, in the order of the file tree. `node_modules` and what git ignores are left
 * out, unless a pattern to include names them.
 */
export function* listFiles(root: string, include: FilePatterns, exclude: FilePatterns): Generator<ListedFile> {
  const ignored = ignoredPaths(root);

  function* walk(folder: string): Generator<ListedFile> {
    for (const { name, isDirectory } of readFolder(path.join(root, folder))) {
      const relPath = folder === "" ? name : `${folder}/${name}`;
      const isSkipped = ignored.has(relPath) || (isDirectory && SKIPPED_FOLDERS.has(name));
      if (isSkipped && !include.names(name)) continue;
      if (exclude.matches(relPath) || isExcluded(relPath)) continue;
      if (isDirectory) yield* walk(relPath);
      else if (include.isEmpty || include.matches(relPath)) yield { path: path.join(root, relPath), name, folder };
    }
  }

  yield* walk("");
}
