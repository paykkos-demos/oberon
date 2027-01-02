import type { ChangeGroupId } from "./change-groups-store";
import type { FileChange, GitStatus } from "./parse-status";

export interface FileChangeRow {
  key: string;
  inGroup: ChangeGroupId;
  change: FileChange;
}

export type ChangeRow =
  | { key: string; group: ChangeGroupId; label: string; changes: readonly FileChange[]; open: boolean }
  | FileChangeRow;

const GROUPS: ReadonlyArray<{ id: ChangeGroupId; label: string }> = [
  { id: "staged", label: "Staged" },
  { id: "unstaged", label: "Changes" },
];

/** The keys of the files among the rows, which are the rows that can be selected. */
export const fileKeys = (rows: ChangeRow[]) => rows.filter((row) => "change" in row).map((row) => row.key);

/** The rows of the view. A group without files has none. */
export function changeRows(status: GitStatus, collapsed: ReadonlySet<ChangeGroupId>): ChangeRow[] {
  return GROUPS.flatMap(({ id, label }): ChangeRow[] => {
    const changes = status[id];
    if (changes.length === 0) return [];
    const open = !collapsed.has(id);
    return [
      { key: id, group: id, label, changes, open },
      ...(open ? changes.map((change) => ({ key: `${id}:${change.path}`, inGroup: id, change })) : []),
    ];
  });
}
