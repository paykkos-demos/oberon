import { useEffect } from "react";
import { useLatest } from "../shared/use-latest";
import type { ChangeGroupId } from "../version-control/change-groups-store";
import { followFolder } from "../version-control/follow-folder";
import type { FileChange } from "../version-control/parse-status";
import type { FileDiff } from "./file-diff";
import { readDiff } from "./read-diff";

interface FileDiffOptions {
  root: string;
  /** The tab that shows the changes, or null if the active one does not. */
  tab: string | null;
  group: ChangeGroupId | undefined;
  /** What git status says about the file now. Missing if it has no changes any more. */
  change: FileChange | undefined;
  /** False until git status has answered. */
  isRead: boolean;
  onDiff: (tab: string, diff: FileDiff) => void;
}

const NO_CHANGES: FileDiff = { lines: [], note: "no changes" };

/** Reads the changes of the active tab, and again whenever something changes on disk. */
export function useFileDiff({ root, tab, group, change, isRead, onDiff }: FileDiffOptions): void {
  const latest = useLatest({ change, onDiff });
  const { path, kind, from } = change ?? {};

  useEffect(() => {
    if (!isRead || tab === null || group === undefined) return;
    if (path === undefined) return latest.current.onDiff(tab, NO_CHANGES);
    return followFolder(root, async (signal) => {
      const current = latest.current.change;
      if (!current) return;
      const diff = await readDiff(root, current, group, signal);
      if (!signal.aborted) latest.current.onDiff(tab, diff);
    });
  }, [root, tab, group, path, kind, from, isRead, latest]);
}
