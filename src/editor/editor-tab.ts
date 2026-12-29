import fs from "node:fs";
import path from "node:path";
import { findLanguageForFilename } from "ts-syntax-highlighter";

export interface EditorTab {
  path: string;
  name: string;
  filetype: string;
  content: string;
}

function readText(file: string): string {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return "";
  }
}

export function readTab(file: string): EditorTab {
  const name = path.basename(file);
  const filetype = findLanguageForFilename(name)?.id ?? "text";
  return { path: file, name, filetype, content: readText(file) };
}
