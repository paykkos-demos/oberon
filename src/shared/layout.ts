export const DEFAULT_NAVIGATION_WIDTH = 48;
export const MIN_NAVIGATION_WIDTH = 24;
export const MIN_EDITOR_WIDTH = 24;

export const DIVIDER_WIDTH = 1;

/** The width the navigation panel gets: the wanted one, as far as both panels keep their minimum. */
export function fitNavigationWidth(wanted: number, available: number): number {
  return Math.max(MIN_NAVIGATION_WIDTH, Math.min(wanted, available - DIVIDER_WIDTH - MIN_EDITOR_WIDTH));
}
