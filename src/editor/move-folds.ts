import type { Fold } from "../highlighting/find-folds";
import { changedPart } from "../shared/undo-history";

function countLineBreaks(text: string, from: number, to: number): number {
  let count = 0;
  for (let at = text.indexOf("\n", from); at !== -1 && at < to; at = text.indexOf("\n", at + 1)) count++;
  return count;
}

/** The lines an edit changed, and by how many the lines after them moved. */
function changedLines(old: string, text: string) {
  let { start, oldEnd, end } = changedPart(old, text);
  // A line break next to others could be any of them. The last one counts, so that Enter in front of a `}` stays outside of its block.
  const [longer, longerEnd] = end > oldEnd ? [text, end] : [old, oldEnd];
  if (start === Math.min(oldEnd, end)) {
    let steps = 0;
    while (longerEnd + steps < longer.length && longer[start + steps] === longer[longerEnd + steps]) steps++;
    start += steps;
    oldEnd += steps;
    end += steps;
  }
  const first = countLineBreaks(old, 0, start);
  const last = first + countLineBreaks(old, start, oldEnd);
  const moved = countLineBreaks(text, start, end) - (last - first);
  return { first, last, moved, endsLine: oldEnd === old.length || old[oldEnd] === "\n" };
}

/**
 * Moves folded blocks along with an edit above them. A block opens when the edit changes its hidden lines, so that
 * nothing changes unseen.
 */
export function moveFolds(folds: readonly Fold[], old: string, text: string): readonly Fold[] {
  if (old === text || folds.length === 0) return folds;
  const { first, last, moved, endsLine } = changedLines(old, text);
  return folds.flatMap((fold) => {
    if (first > fold.end) return [fold];
    // A new line at the end of the first line would be one of the hidden ones.
    if (last < fold.start || (last === fold.start && !(endsLine && moved !== 0))) {
      return [{ start: fold.start + moved, end: fold.end + moved }];
    }
    return [];
  });
}

/** Where the blocks of a text probably are after an edit, until they are searched again. */
export function moveBlocks(blocks: readonly Fold[], old: string, text: string): readonly Fold[] {
  if (old === text) return blocks;
  const { last, moved } = changedLines(old, text);
  if (moved === 0) return blocks;
  return blocks
    .map(({ start, end }) => ({ start: start > last ? start + moved : start, end: end >= last ? end + moved : end }))
    .filter(({ start, end }) => end > start);
}
