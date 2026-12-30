import { searchFiles, type FileMatches, type SearchRequest } from "./search-files";

export type SearchReply = { files: FileMatches[]; isDone: boolean } | { error: string };

declare const self: Worker;

const REPLY_EVERY_MS = 100;

/** Runs beside the app, which stays usable meanwhile and can stop a search at any point. */
self.onmessage = ({ data }: MessageEvent<SearchRequest>) => {
  const reply = (message: SearchReply) => self.postMessage(message);
  let files: FileMatches[] = [];
  let lastReply = performance.now();
  try {
    for (const file of searchFiles(data)) {
      if (file) files.push(file);
      if (performance.now() - lastReply < REPLY_EVERY_MS) continue;
      reply({ files, isDone: false });
      files = [];
      lastReply = performance.now();
    }
    reply({ files, isDone: true });
  } catch (error) {
    reply({ error: error instanceof Error ? error.message : String(error) });
  }
};
