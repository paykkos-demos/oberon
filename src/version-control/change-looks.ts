import { palette } from "../shared/theme";
import type { ChangeKind } from "./parse-status";

/** The letter and the color of each kind of change, in the list of changed files and on tabs. */
export const CHANGE_LOOKS: Record<ChangeKind, { letter: string; color: string }> = {
  modified: { letter: "M", color: palette.gitModified },
  added: { letter: "A", color: palette.gitAdded },
  deleted: { letter: "D", color: palette.gitDeleted },
  renamed: { letter: "R", color: palette.gitAdded },
  copied: { letter: "C", color: palette.gitAdded },
  untracked: { letter: "U", color: palette.gitAdded },
  conflict: { letter: "!", color: palette.gitDeleted },
};
