import path from "node:path";
import type { Stats } from "node:fs";
import { languageName } from "../highlighting/languages";
import { isPixelFile, isSvgFile } from "../pictures/picture-files";

/** What kind of item this is, in words. */
export function fileType(file: string, stats: Pick<Stats, "isDirectory" | "isSymbolicLink" | "isFile">): string {
  if (stats.isDirectory()) return "Folder";
  if (stats.isSymbolicLink()) return "Link";
  // Such as a socket.
  if (!stats.isFile()) return "Special file";
  const ending = path.extname(file).slice(1).toUpperCase();
  if (isPixelFile(file) || isSvgFile(file)) return `${ending} picture`;
  const name = languageName(path.basename(file)) ?? ending;
  return name === "" ? "File" : `${name} file`;
}
