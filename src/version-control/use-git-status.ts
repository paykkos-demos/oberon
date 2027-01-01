import { useEffect, useState } from "react";
import { followFolder } from "./follow-folder";
import { NO_REPOSITORY, readGitStatus, type GitResult } from "./git-status";

export interface FolderGitStatus extends GitResult {
  /** False until git has answered for the folder. */
  isRead: boolean;
}

const UNREAD: FolderGitStatus = { ...NO_REPOSITORY, isRead: false };

/** The branch and the changed files. It follows changes on disk, and is also read again regularly. */
export function useGitStatus(root: string): FolderGitStatus {
  const [status, setStatus] = useState(UNREAD);

  useEffect(() => {
    const stop = followFolder(root, async (signal) => {
      const next = { ...(await readGitStatus(root, signal)), isRead: true };
      if (!signal.aborted) setStatus((last) => (Bun.deepEquals(last, next) ? last : next));
    });
    return () => {
      stop();
      setStatus(UNREAD);
    };
  }, [root]);

  return status;
}
