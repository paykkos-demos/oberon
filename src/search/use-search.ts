import { useEffect } from "react";
import { useLatest } from "../shared/use-latest";
import type { FileMatches, SearchRequest } from "./search-files";
import type { SearchOptions } from "./search-options";
import { NO_RESULT, useSearchResultStore, type SearchResult } from "./search-result-store";
import type { SearchReply } from "./search-worker";

/** In the apps, all code is in one file, and only the worker keeps its folder. */
const WORKER_FILE = Bun.isStandaloneExecutable ? "./search/search-worker.js" : "./search-worker.ts";

/** Waits until the user stops typing. */
export const SEARCH_DELAY_MS = 250;

function startWorker(request: SearchRequest, onReply: (reply: SearchReply) => void): Worker {
  const worker = new Worker(new URL(WORKER_FILE, import.meta.url).href);
  worker.onmessage = ({ data }: MessageEvent<SearchReply>) => onReply(data);
  worker.onerror = ({ message }) => onReply({ error: message });
  worker.postMessage(request);
  return worker;
}

/**
 * Searches the files of a folder, again whenever the options or `run` change. The last results stay
 * until the first new ones arrive.
 */
export function useSearch(
  root: string,
  options: SearchOptions,
  run: number,
  getOpenFiles: () => SearchRequest["openFiles"],
): SearchResult {
  const getOpenFilesRef = useLatest(getOpenFiles);

  useEffect(() => {
    const { setState: setResult } = useSearchResultStore;
    setResult((last) => (options.query === "" || last.root !== root ? NO_RESULT : last));
    if (options.query === "") return;
    let worker: Worker | undefined;
    let files: FileMatches[] = [];

    const timer = setTimeout(() => {
      worker = startWorker({ root, options, openFiles: getOpenFilesRef.current() }, (reply) => {
        if ("error" in reply) {
          setResult({ root, status: "done", files: [], error: reply.error });
          return;
        }
        files = [...files, ...reply.files];
        setResult({ root, status: reply.isDone ? "done" : "searching", files, error: null });
      });
    }, SEARCH_DELAY_MS);

    return () => {
      clearTimeout(timer);
      worker?.terminate();
    };
  }, [root, options, run, getOpenFilesRef]);

  return useSearchResultStore();
}
