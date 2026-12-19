/**
 * The layout constants the panels share: the fixed widths and gaps that decide how
 * the terminal's columns are split between the panels.
 *
 * They live here rather than in the view that composes the panels so that every
 * consumer which needs to know how much room it has reads the same numbers the
 * view lays out with — the tree's fixed width, the gap between the panels —
 * instead of each repeating a magic number of its own.
 */

/** Fixed width of the file-tree sidebar, in columns. */
export const TREE_PANEL_WIDTH = 32;

/** The gap between the two panels, in columns. */
export const PANEL_GAP = 1;