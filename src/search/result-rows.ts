import type { SearchMatch } from "./find-matches";
import { MAX_MATCHES, type FileMatches } from "./search-files";
import type { SearchResult } from "./use-search";

export type ResultRow =
  | { key: string; file: FileMatches; isOpen: boolean }
  | { key: string; path: string; match: SearchMatch };

/** One row for each file, followed by its matches unless they are hidden. */
export function resultRows(files: FileMatches[], collapsed: ReadonlySet<string>): ResultRow[] {
  return files.flatMap((file): ResultRow[] => {
    const isOpen = !collapsed.has(file.path);
    const matches = file.matches.map((match) => ({
      key: `${file.path}:${match.line}:${match.character}`,
      path: file.path,
      match,
    }));
    return [{ key: file.path, file, isOpen }, ...(isOpen ? matches : [])];
  });
}

const counted = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;

/** The line above the results. */
export function resultSummary({ status, files, error }: SearchResult): string {
  if (error !== null) return error;
  if (status === "idle") return "";
  const count = files.reduce((sum, file) => sum + file.matches.length, 0);
  if (count === 0) return status === "searching" ? "searching…" : "no results";
  const more = count >= MAX_MATCHES ? "first " : "";
  return `${more}${counted(count, "result")} in ${counted(files.length, "file")}`;
}
