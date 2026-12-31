export const DEFAULT_NAVIGATION_WIDTH = 48;
export const MIN_NAVIGATION_WIDTH = 24;
export const MIN_EDITOR_WIDTH = 24;

/** The columns or rows of a bar between two panels. */
export const DIVIDER_SIZE = 1;

/** The empty columns between the sides of a panel's frame and its content, also beside its scrollbars. */
export const CONTENT_MARGIN = 1;

/** The width the navigation panel gets: the wanted one, as far as both panels keep their minimum. */
export function fitNavigationWidth(wanted: number, available: number): number {
  return Math.max(MIN_NAVIGATION_WIDTH, Math.min(wanted, available - DIVIDER_SIZE - MIN_EDITOR_WIDTH));
}
