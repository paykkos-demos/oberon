import type { TreeEntry } from "./read-directory";

export const INDENT = 2;
export const INDICATOR_WIDTH = 1;
export const ICON_WIDTH = 2;
export const GAP = 1;

/** The columns a row's visible parts take up, from its indicator to the end of its name. */
export function rowColumns(entry: TreeEntry): { start: number; end: number } {
  const start = entry.depth * INDENT;
  return { start, end: start + INDICATOR_WIDTH + GAP + ICON_WIDTH + GAP + Bun.stringWidth(entry.name) };
}
