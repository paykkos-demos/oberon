import type { SearchMatch } from "./find-matches";
import { MAX_MATCHES, type FileMatches } from "./search-files";
import { countResults, type SearchResult } from "./search-result-store";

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
export function resultSummary(result: SearchResult): string {
  const { status, files, error } = result;
  if (error !== null) return error;
  if (status === "idle") return "";
  const count = countResults(result);
  if (count === 0) return status === "searching" ? "searching…" : "no results";
  const more = count >= MAX_MATCHES ? "first " : "";
  return `${more}${counted(count, "result")} in ${counted(files.length, "file")}`;
}
