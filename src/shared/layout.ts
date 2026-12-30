export const DEFAULT_TREE_WIDTH = 32;
export const MIN_TREE_WIDTH = 16;
export const MIN_EDITOR_WIDTH = 24;

export const DIVIDER_WIDTH = 1;

/** The width the tree gets: the wanted one, as far as both panels keep their minimum. */
export function fitTreeWidth(wanted: number, available: number): number {
  return Math.max(MIN_TREE_WIDTH, Math.min(wanted, available - DIVIDER_WIDTH - MIN_EDITOR_WIDTH));
}
