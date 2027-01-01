import fs from "node:fs";
import path from "node:path";

const MESSAGES: Partial<Record<string, string>> = {
  ENOENT: "This item no longer exists.",
  EACCES: "Oberon has no permission to rename this item.",
  EPERM: "Oberon has no permission to rename this item.",
  EROFS: "This disk is read-only.",
  EBUSY: "Another program is using this item.",
  ENAMETOOLONG: "This name is too long.",
  EEXIST: "An item with this name already exists.",
  ENOTEMPTY: "An item with this name already exists.",
};

const idOf = (file: string) => {
  const stats = fs.lstatSync(file, { bigint: true, throwIfNoEntry: false });
  return stats && `${stats.dev}:${stats.ino}`;
};

/** macOS and Windows take names for the same that differ in case, and macOS also other forms of the same letters. */
const fold = (name: string) => name.normalize("NFC").toLowerCase();

/** Whether another item has the name. An item whose own name only changes its case is not in its own way. */
function isTaken(from: string, to: string): boolean {
  const target = idOf(to);
  if (target === undefined) return false;
  const [oldName, newName] = [path.basename(from), path.basename(to)];
  const isItself = target === idOf(from) && fold(oldName) === fold(newName);
  // Two names of one file, such as hard links, are both listed.
  return !isItself || fs.readdirSync(path.dirname(to)).includes(newName);
}

/** Renames a file or folder without ever replacing another one. Returns why it failed, or null. */
export function renameOnDisk(from: string, to: string): string | null {
  try {
    if (idOf(from) === undefined) return MESSAGES.ENOENT!;
    // The rename itself would replace a file without asking.
    if (isTaken(from, to)) return MESSAGES.EEXIST!;
    fs.renameSync(from, to);
    return null;
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    return MESSAGES[code ?? ""] ?? message;
  }
}
