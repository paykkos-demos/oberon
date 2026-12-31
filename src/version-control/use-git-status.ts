import { useEffect, useState } from "react";
import { NO_REPOSITORY, readGitStatus, type GitResult } from "./git-status";
import { watchFolder } from "./watch-folder";

/** Collects the changes that come together, such as those of one git command. */
const SETTLE_MS = 100;
/** For everything the watcher does not see. */
const PAUSE_MS = 1000;

export interface FolderGitStatus extends GitResult {
  /** False until git has answered for the folder. */
  isRead: boolean;
}

const UNREAD: FolderGitStatus = { ...NO_REPOSITORY, isRead: false };

/** The branch and the changed files. It follows changes on disk, and is also read again regularly. */
export function useGitStatus(root: string): FolderGitStatus {
  const [status, setStatus] = useState(UNREAD);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let isReading = false;
    let hasChanged = false;

    const update = async () => {
      isReading = true;
      hasChanged = false;
      const next = { ...(await readGitStatus(root, controller.signal)), isRead: true };
      isReading = false;
      if (controller.signal.aborted) return;
      setStatus((last) => (Bun.deepEquals(last, next) ? last : next));
      schedule(hasChanged ? SETTLE_MS : PAUSE_MS);
    };
    const schedule = (delay: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => void update(), delay);
    };
    const stopWatching = watchFolder(root, () => {
      // Only the first change starts the wait, so a steady stream of them cannot hold it up.
      if (!hasChanged && !isReading) schedule(SETTLE_MS);
      hasChanged = true;
    });
    void update();

    return () => {
      controller.abort();
      stopWatching();
      clearTimeout(timer);
      setStatus(UNREAD);
    };
  }, [root]);

  return status;
}
