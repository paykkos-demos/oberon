import type { TagName } from "../highlighting/tags";
import { changedPart } from "../shared/undo-history";
import type { PaintedBrackets } from "./use-highlighting";

/** A range in the text. */
export interface PairPart {
  start: number;
  end: number;
}

type FindPair = (offset: number) => PairPart[];

/** Finds the tag name at an offset, with its partner. `atEnd` also counts the place right behind the name. */
export function tagPairAt(tags: TagName[], offset: number, atEnd: boolean): PairPart[] {
  return tags
    .filter(({ start, end }) => offset >= start && (offset < end || (atEnd && offset === end)))
    .flatMap((tag) => (tag.partner ? [tag, tag.partner] : [tag]));
}

/**
 * Finds the bracket at an offset, with its partner. The brackets are only searched when the text is painted, which is
 * a moment after an edit. Until then, those outside of the edited part move along with the text.
 */
export function bracketFinder(painted: PaintedBrackets | null, text: string, path: string | null): FindPair {
  if (!painted || (painted.content !== text && painted.path !== path)) return () => [];
  const { content, brackets } = painted;
  const { start, oldEnd, end } = content === text ? { start: 0, oldEnd: 0, end: 0 } : changedPart(content, text);
  const moved = end - oldEnd;
  return (offset) => {
    if (offset >= start && offset < end) return [];
    const partner = brackets.get(offset < start ? offset : offset - moved);
    if (partner === undefined || (partner >= start && partner < oldEnd)) return [];
    return [offset, partner < start ? partner : partner + moved].map((at) => ({ start: at, end: at + 1 }));
  };
}

/** The pair at the caret. Of two brackets side by side, the one behind the caret counts, which a block caret covers. */
export function bracketPairAtCaret(find: FindPair, caret: number): PairPart[] {
  const behind = find(caret);
  return behind.length > 0 ? behind : find(caret - 1);
}
