export interface MenuEntry {
  id: string;
  label: string;
  /** The key command, shown at the right end. */
  keys?: string;
  /** The entries of its submenu. Such an entry only opens it. */
  children?: readonly MenuEntry[];
}

/** What the right end of an entry shows. */
export const menuHint = (item: MenuEntry) => (item.children ? "▸" : item.keys);

const KEYS_GAP = 3;
const BORDER_AND_PADDING = 4;

/** The keys form a column of their own, right of the longest label. */
export function menuWidth(items: readonly MenuEntry[]): number {
  const labels = Math.max(...items.map((item) => item.label.length));
  const keys = Math.max(...items.map((item) => menuHint(item)?.length ?? 0));
  return labels + (keys > 0 ? KEYS_GAP + keys : 0) + BORDER_AND_PADDING;
}
