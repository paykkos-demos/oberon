import fs from "node:fs";

const MESSAGES: Partial<Record<string, string>> = {
  ENOENT: "The folder for this item no longer exists.",
  ENOTDIR: "The folder for this item no longer exists.",
  EACCES: "Oberon has no permission to create items in this folder.",
  EPERM: "Oberon has no permission to create items in this folder.",
  EROFS: "This disk is read-only.",
  ENOSPC: "This disk is full.",
  ENAMETOOLONG: "This name is too long.",
  EEXIST: "An item with this name already exists.",
  EISDIR: "An item with this name already exists.",
};

/** Creates an empty file or folder without ever replacing another item. Returns why it failed, or null. */
export function createOnDisk(file: string, isDirectory: boolean): string | null {
  try {
    // Both fail if the name exists, in one step with creating the item.
    if (isDirectory) fs.mkdirSync(file);
    else fs.writeFileSync(file, "", { flag: "wx" });
    return null;
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    return MESSAGES[code ?? ""] ?? message;
  }
}
