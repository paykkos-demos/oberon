export interface TabBarTab {
  path: string;
  name: string;
}

const TAB_NAME_MAX = 24;
const TAB_CHROME_WIDTH = 9;

export function shortTabName(name: string): string {
  return name.length > TAB_NAME_MAX ? `${name.slice(0, TAB_NAME_MAX - 1)}…` : name;
}

function tabWidth(name: string): number {
  return Math.min(name.length, TAB_NAME_MAX) + TAB_CHROME_WIDTH;
}

export function intoRows(tabs: TabBarTab[], available: number): TabBarTab[][] {
  const rows: TabBarTab[][] = [];
  let row: TabBarTab[] = [];
  let used = 0;

  for (const tab of tabs) {
    const width = tabWidth(tab.name);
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
