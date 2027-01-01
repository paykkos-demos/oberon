import { dirname } from "node:path";
import type { Picture } from "../pictures/load-picture";
import { inOneLine, shortPath } from "../shared/short-path";
import { sizeText } from "../shared/size-text";
import type { FileInfo } from "./file-info";
import type { FolderSize } from "./folder-size";

const KILOBYTE = 1024;

const count = (value: number, one: string, many = `${one}s`) => `${value.toLocaleString("en")} ${value === 1 ? one : many}`;

/** Such as `12.3 KB (12,595 bytes)`. */
const exactSize = (bytes: number) => (bytes < KILOBYTE ? count(bytes, "byte") : `${sizeText(bytes)} (${count(bytes, "byte")})`);

/** In the time zone of the user. The month is a word, so that nobody mixes it up with the day. */
const dateText = (date: Date) => date.toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" });

function folderDetails({ bytes, files, folders, unreadable }: FolderSize, isComplete: boolean): [string, string][] {
  const soFar = isComplete ? "" : ", counting…";
  const details: [string, string][] = [
    ["Size", exactSize(bytes) + soFar],
    ["Contains", `${count(files, "file")}, ${count(folders, "folder")}`],
  ];
  if (unreadable > 0) details.push(["Not counted", `${count(unreadable, "item")} that cannot be read`]);
  return details;
}

export type PictureSize = Pick<Picture, "width" | "height"> | "loading" | "unknown";

function dimensions(size: PictureSize): string {
  if (size === "loading") return "Reading…";
  return size === "unknown" ? "Unknown" : `${size.width} × ${size.height} pixels`;
}

interface Details {
  path: string;
  info: FileInfo;
  content: FolderSize | null;
  isComplete: boolean;
  /** Null for items that are no pictures. */
  picture: PictureSize | null;
}

/** The rows of the info modal, as pairs of a label and a text. */
export function infoDetails({ path, info, content, isComplete, picture }: Details): [label: string, text: string][] {
  const details: [string, string][] = [["Location", inOneLine(shortPath(dirname(path)))]];
  if (info.linkTarget !== null) details.push(["Points to", inOneLine(info.linkTarget)]);
  if (content) details.push(...folderDetails(content, isComplete));
  else if (info.size !== null) details.push(["Size", exactSize(info.size)]);
  if (picture !== null) details.push(["Dimensions", dimensions(picture)]);
  details.push(["Changed", dateText(info.changed)]);
  if (info.created) details.push(["Created", dateText(info.created)]);
  details.push(["Permissions", info.permissions]);
  return details;
}
