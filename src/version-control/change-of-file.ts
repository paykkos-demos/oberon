import fs from "node:fs";
import path from "node:path";
import type { ChangeKind, GitStatus } from "./parse-status";

/** macOS can give the same name in two forms of the same letters. */
const fold = (file: string) => file.normalize("NFC");

/** The path of a folder in its repository, or an empty text at the top. git gives all paths from the top. */
function folderInRepository(folder: string): string {
  try {
    const real = fs.realpathSync(folder);
    for (let top = real; ; top = path.dirname(top)) {
      if (fs.existsSync(path.join(top, ".git"))) return path.relative(top, real);
      if (top === path.dirname(top)) return "";
    }
  } catch {
    return "";
  }
}

/** The full path of a file that git names. It starts with the open folder as it is written there, unless the file is outside of it. */
export function pathOfChange(root: string, file: string): string {
  const inFolder = path.relative(folderInRepository(root), file);
  return path.resolve(inFolder.startsWith("..") ? fs.realpathSync(root) : root, inFolder);
}

/** Finds the change of a file, or the most important one in a folder, by its full path. */
export type ChangeOf = (file: string, isDirectory?: boolean) => ChangeKind | undefined;

/** Which change gives a folder its color, as in VS Code. Deleted files do not count, because the tree does not show them. */
const importance = (kind: ChangeKind) => (kind === "conflict" ? 3 : kind === "modified" ? 2 : kind === "deleted" ? 0 : 1);

/** The change for each folder above a changed file. The top of the repository is ".". */
function folderKinds(files: ReadonlyMap<string, ChangeKind>): Map<string, ChangeKind> {
  const folders = new Map<string, ChangeKind>();
  for (const [file, kind] of files) {
    if (importance(kind) === 0) continue;
    for (let folder = file; folder !== "."; ) {
      folder = path.posix.dirname(folder);
      const known = folders.get(folder);
      // Then the folders above have one that is at least as important too.
      if (known && importance(known) >= importance(kind)) break;
      folders.set(folder, kind);
    }
  }
  return folders;
}

/** As in VS Code, a change that is not staged counts more than a staged one. */
export function changeFinder(root: string, { staged, unstaged }: Pick<GitStatus, "staged" | "unstaged">): ChangeOf {
  if (staged.length + unstaged.length === 0) return () => undefined;
  const kinds = new Map<string, ChangeKind>([...staged, ...unstaged].map((change) => [fold(change.path), change.kind]));
  const folders = folderKinds(kinds);
  const folder = folderInRepository(root);
  return (file, isDirectory = false) => {
    const inRepository = path.join(folder, path.relative(root, file));
    return (isDirectory ? folders : kinds).get(fold(inRepository.replaceAll(path.sep, "/")));
  };
}
