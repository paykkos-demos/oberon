import type { ChangeGroupId } from "../version-control/change-groups-store";
import type { FileDiff } from "./file-diff";

/** The file whose changes a tab shows, instead of the text of the file. */
export interface ChangeSource {
  group: ChangeGroupId;
  /** The full path. */
  file: string;
  /** The path from the top of the repository, as git gives it. */
  path: string;
}

export interface TabChanges extends ChangeSource {
  /** As it was last read, or null before that. */
  diff: FileDiff | null;
}

/** The id of a text element that shows changes. */
export const CHANGED_TEXT_ID = "changed-text";

/** What stands for a path in the tab, so that the file can also have a regular tab, and one for each group. */
export const changeTabPath = ({ group, file }: ChangeSource) => `${group}:${file}`;

/** What a tab says behind its name, in the words of the list of changed files. */
export const CHANGE_TAB_LABELS: Record<ChangeGroupId, string> = { staged: "(staged)", unstaged: "(changes)" };
