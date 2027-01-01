import fs from "node:fs";
import { fileType } from "./file-type";

/** What the system knows about an item without reading its content. */
export interface FileInfo {
  type: string;
  /** In bytes, or null for a folder, which has to be added up. */
  size: number | null;
  changed: Date;
  /** Null if the disk does not keep it. */
  created: Date | null;
  permissions: string;
  /** What a link points to, as it is written in the link. */
  linkTarget: string | null;
}

const WRITE = 0o200;

/** Such as `rwxr-xr-x (755)`. Windows only knows whether a file is read-only. */
export function permissionText(mode: number, platform: NodeJS.Platform = process.platform): string {
  if (platform === "win32") return mode & WRITE ? "Read and write" : "Read only";
  const bits = mode & 0o777;
  const letters = [..."rwxrwxrwx"].map((letter, i) => (bits & (1 << (8 - i)) ? letter : "-")).join("");
  return `${letters} (${bits.toString(8).padStart(3, "0")})`;
}

/** Reads the details of the item itself, not of what a link points to. Throws if it cannot. */
export function readFileInfo(file: string): FileInfo {
  const stats = fs.lstatSync(file);
  return {
    type: fileType(file, stats),
    size: stats.isDirectory() ? null : stats.size,
    changed: stats.mtime,
    created: stats.birthtimeMs > 0 ? stats.birthtime : null,
    permissions: permissionText(stats.mode),
    linkTarget: stats.isSymbolicLink() ? fs.readlinkSync(file) : null,
  };
}

/** Whether the content can be read as a file. Reading a pipe would wait forever. */
export const isRegularFile = (file: string) => fs.lstatSync(file, { throwIfNoEntry: false })?.isFile() ?? false;
