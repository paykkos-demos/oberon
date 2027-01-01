import type { TokenLine } from "ts-syntax-highlighter";
import type { BracketPairs } from "./find-brackets";
import { findTags } from "./find-tags";
import { isMarkdown } from "./languages";
import { commentFolds, headingFolds, indentFolds } from "./line-folds";

/** A block that can be folded. Its first line stays visible, and those after it up to `end` are hidden. */
export interface Fold {
  start: number;
  end: number;
}

const CLOSES_FIRST = /^\s*(?:[)\]}]|<\/)/;
/** What may follow a closing bracket on a line that is hidden with its block. */
const ONLY_CLOSES = /^[\s)\]},;]*$/;

/** Turns an index in the text into the number of its line. */
function lineFinder(lines: string[]): (index: number) => number {
  const starts: number[] = [];
  let start = 0;
  for (const line of lines) {
    starts.push(start);
    start += line.length + 1;
  }
  return (index) => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (starts[middle] <= index) low = middle;
      else high = middle - 1;
    }
    return low;
  };
}

/** Finds the blocks of a text, at most one per line, in order. `tokenLines` and `brackets` belong to the same text. */
export function findFolds(source: string, tokenLines: TokenLine[], brackets: BracketPairs, language: string): Fold[] {
  const lines = source.split("\n");
  const lineOf = lineFinder(lines);
  const folds = new Map<number, number>();
  const comments = commentFolds(lines, tokenLines);
  const isInComment = new Set(comments.flatMap(({ start, end }) => Array.from({ length: end - start }, (_, i) => start + i + 1)));

  const add = ({ start, end }: Fold) => {
    if (end > start && !isInComment.has(start)) folds.set(start, Math.max(end, folds.get(start) ?? 0));
  };
  /** The line that closes a block stays visible if it starts with that, such as with `}`. */
  const addPair = (open: number, close: number, closeEnd: number) => {
    const start = lineOf(open);
    const end = lineOf(close);
    const rest = source.slice(closeEnd, source.indexOf("\n", closeEnd) === -1 ? undefined : source.indexOf("\n", closeEnd));
    const hidesLast = !CLOSES_FIRST.test(lines[end]) && ONLY_CLOSES.test(rest);
    add({ start, end: hidesLast ? end : end - 1 });
  };

  comments.forEach(add);
  if (isMarkdown(language)) headingFolds(lines).forEach(add);
  for (const [open, close] of brackets) if (open < close) addPair(open, close, close + 1);
  for (const { start, partner } of findTags(source, language)) {
    if (partner && partner.start > start) addPair(start, partner.start, source.indexOf(">", partner.end) + 1 || partner.end);
  }
  // Brackets and tags say exactly where a block ends, so the indentation only counts for the other lines.
  for (const fold of indentFolds(lines)) if (!folds.has(fold.start)) add(fold);
  return [...folds].map(([start, end]) => ({ start, end })).sort((a, b) => a.start - b.start);
}
