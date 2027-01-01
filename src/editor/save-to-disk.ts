import fs from "node:fs";
import { decodeText, encodeText, type FileText } from "./file-text";

const MESSAGES: Partial<Record<string, string>> = {
  ENOENT: "The folder of this file no longer exists.",
  ENOTDIR: "The folder of this file no longer exists.",
  EACCES: "Oberon has no permission to change this file.",
  EPERM: "Oberon has no permission to change this file.",
  EROFS: "This disk is read-only.",
  ENOSPC: "This disk is full.",
  EDQUOT: "Your space on this disk is used up.",
  EBUSY: "Another program is using this file.",
  EISDIR: "There is a folder with this name now.",
  EEXIST: "Another item with this name already exists.",
};

/** `conflict` means that something else changed the file, so nothing was written. */
export type SaveResult = { disk: FileText } | { failure: string } | "conflict";

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code ?? "";

function write(fd: number, bytes: Buffer): void {
  for (let done = 0; done < bytes.length; ) done += fs.writeSync(fd, bytes, done, bytes.length - done, done);
  fs.ftruncateSync(fd, bytes.length);
  try {
    fs.fsyncSync(fd);
  } catch (error) {
    // Some network disks cannot do this. Only these mean that the text is not on the disk.
    if (["EIO", "ENOSPC", "EDQUOT"].includes(codeOf(error))) throw error;
  }
}

/** Writes into the file itself, which keeps its permissions, its owner and links to it. */
function replaceContent(fd: number, old: Buffer, bytes: Buffer): void {
  try {
    write(fd, bytes);
  } catch (error) {
    try {
      write(fd, old);
    } catch {
      throw new Error(`The file on the disk may be incomplete now. ${MESSAGES[codeOf(error)] ?? (error as Error).message}`);
    }
    throw error;
  }
}

/** Opens an existing file for reading and writing, without emptying it. Returns null if there is none. */
function openExisting(file: string): number | null {
  try {
    return fs.openSync(file, "r+");
  } catch (error) {
    if (codeOf(error) === "ENOENT") return null;
    throw error;
  }
}

/**
 * Saves a text. `before` is the file as Oberon last saw it, or null if there was none. If it is different now, only
 * `overwrite` replaces it. A file that is gone is created again.
 */
export function saveToDisk(file: string, text: string, before: FileText | null, overwrite = false): SaveResult {
  const bytes = encodeText(text, before);
  const { isExact: _, ...disk } = decodeText(bytes);
  let fd: number | null = null;
  try {
    fd = openExisting(file);
    if (fd === null) {
      // Fails if another program creates the file right now.
      fs.writeFileSync(file, bytes, { flag: "wx" });
      return { disk };
    }
    if (!fs.fstatSync(fd).isFile()) return { failure: "This is not a regular file." };
    const old = fs.readFileSync(fd);
    if (old.equals(bytes)) return { disk };
    const isKnown = before !== null && old.equals(encodeText(before.text, before));
    if (!isKnown && !overwrite) return "conflict";
    replaceContent(fd, old, bytes);
    return { disk };
  } catch (error) {
    return { failure: MESSAGES[codeOf(error)] ?? (error as Error).message };
  } finally {
    if (fd !== null) fs.closeSync(fd);
  }
}
