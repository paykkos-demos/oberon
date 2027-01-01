import type { Fold } from "../highlighting/find-folds";
import type { FoldCommand } from "./fold-keys";
import { moveBlocks } from "./move-folds";
import type { PaintedText } from "./use-highlighting";

export interface FoldMark extends Fold {
  isFolded: boolean;
}

/** The blocks by their first line. They are only searched when the text is painted, so until then they move along with it. */
export function foldMarks(painted: PaintedText | null, text: string, folds: readonly Fold[]): ReadonlyMap<number, FoldMark> {
  const marks = new Map<number, FoldMark>();
  for (const block of painted ? moveBlocks(painted.folds, painted.content, text) : []) {
    marks.set(block.start, { ...block, isFolded: false });
  }
  // A folded block can always be opened, even if an edit elsewhere means that it is no block any more.
  for (const fold of folds) marks.set(fold.start, { ...fold, isFolded: true });
  return marks;
}

export const toggleFold = (folds: readonly Fold[], { start, end, isFolded }: FoldMark): Fold[] =>
  isFolded ? folds.filter((fold) => fold.start !== start) : [...folds, { start, end }];

/** The line of the block that a key folds or opens: the innermost one around the caret that is still open, as in VS Code. */
export function blockAtCaret(marks: ReadonlyMap<number, FoldMark>, row: number, command: FoldCommand): number | null {
  if (command === "unfold") return marks.get(row)?.isFolded ? row : null;
  const around = [...marks.values()].filter(({ start, end, isFolded }) => !isFolded && start <= row && end >= row);
  return around.length > 0 ? Math.max(...around.map(({ start }) => start)) : null;
}
