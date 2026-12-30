import fs from "node:fs";
import { readFilePatterns } from "./file-patterns";
import { findMatches, type SearchMatch } from "./find-matches";
import { listFiles, type ListedFile } from "./list-files";
import { searchExpression } from "./search-expression";
import type { SearchOptions } from "./search-options";

export interface FileMatches extends ListedFile {
  matches: SearchMatch[];
}

export interface SearchRequest {
  root: string;
  options: SearchOptions;
  /** The text of the open tabs. It counts instead of the file, which may be older. */
  openFiles: { path: string; content: string }[];
}

export const MAX_MATCHES = 10_000;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const BINARY_CHECK_LENGTH = 8000;

function readText(file: string): string {
  try {
    return fs.statSync(file).size > MAX_FILE_SIZE ? "" : fs.readFileSync(file, "utf8");
  } catch {
    return "";
  }
}

const isBinary = (text: string) => text.slice(0, BINARY_CHECK_LENGTH).includes("\0");

/** Gives the matches of each searched file, or null for a file without any. Stops after `MAX_MATCHES`. */
export function* searchFiles({ root, options, openFiles }: SearchRequest): Generator<FileMatches | null> {
  const expression = searchExpression(options);
  const openTexts = new Map(openFiles.map(({ path, content }) => [path, content]));
  let left = MAX_MATCHES;
  for (const file of listFiles(root, readFilePatterns(options.include), readFilePatterns(options.exclude))) {
    const text = openTexts.get(file.path) ?? readText(file.path);
    const matches = isBinary(text) ? [] : findMatches(text, expression, left);
    left -= matches.length;
    yield matches.length > 0 ? { ...file, matches } : null;
    if (left === 0) return;
  }
}
