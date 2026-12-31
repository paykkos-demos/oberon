import { create } from "zustand";
import type { FileMatches } from "./search-files";

export interface SearchResult {
  root: string;
  status: "idle" | "searching" | "done";
  files: FileMatches[];
  error: string | null;
}

export const NO_RESULT: SearchResult = { root: "", status: "idle", files: [], error: null };

/** The results of the last search. `useSearch` fills it, the search tab and its badge show it. */
export const useSearchResultStore = create<SearchResult>(() => NO_RESULT);

/** The number of results in all files, also of those that are collapsed. */
export const countResults = ({ files }: Pick<SearchResult, "files">) =>
  files.reduce((sum, file) => sum + file.matches.length, 0);
