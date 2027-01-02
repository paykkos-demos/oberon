import type { ChangeKind } from "../version-control/parse-status";

export interface TabBarTab {
  path: string;
  name: string;
  /** What the tab shows of the file, if not its text. */
  label?: string;
  isUnsaved?: boolean;
  /** What git says about the file. */
  change?: ChangeKind;
}

const TAB_NAME_MAX = 24;
const TAB_CHROME_WIDTH = 10;
/** The letter and the gap before it. */
const CHANGE_WIDTH = 2;

export function shortTabName(name: string): string {
  return name.length > TAB_NAME_MAX ? `${name.slice(0, TAB_NAME_MAX - 1)}…` : name;
}

function tabWidth({ name, label, change }: TabBarTab): number {
  return Math.min(name.length, TAB_NAME_MAX) + TAB_CHROME_WIDTH + (label ? label.length + 1 : 0) + (change ? CHANGE_WIDTH : 0);
}

export function intoRows(tabs: TabBarTab[], available: number): TabBarTab[][] {
  const rows: TabBarTab[][] = [];
  let row: TabBarTab[] = [];
  let used = 0;

  for (const tab of tabs) {
    const width = tabWidth(tab);
    if (row.length > 0 && used + width > available) {
      rows.push(row);
      row = [];
      used = 0;
    }
    row.push(tab);
    used += width;
  }
  if (row.length > 0) rows.push(row);

  return rows;
}
