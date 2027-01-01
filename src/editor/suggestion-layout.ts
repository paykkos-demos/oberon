import type { Suggestion } from "../language/suggestion";

const GAP = 3;
const MAX_LABEL = 44;
const MAX_HINT = 28;
const BORDER = 2;
/** The frame and the padding left of the names, which are right below the word. */
const LEFT_OF_LABEL = 2;

export interface ListPlace {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const cutEnd = (text: string, width: number) => (text.length > width ? `${text.slice(0, Math.max(0, width - 1))}…` : text);
/** The end of a module's path says the most. */
const cutStart = (text: string, width: number) => (text.length > width ? `…${text.slice(text.length - width + 1)}` : text);

const hintOf = (item: Suggestion) => (item.importFrom === undefined ? item.kind : cutStart(item.importFrom, MAX_HINT));

/** The width that the names and what is right of them need. */
export function listWidth(items: readonly Suggestion[]): number {
  let label = 0;
  let hint = 0;
  for (const item of items) {
    label = Math.max(label, Math.min(MAX_LABEL, item.label.length));
    hint = Math.max(hint, hintOf(item).length);
  }
  return label + GAP + hint;
}

/** The name and, at the right, what it is or where it is imported from. The name goes first in a narrow list. */
export function rowTexts(item: Suggestion, width: number): { label: string; hint: string } {
  const label = cutEnd(item.label, Math.min(MAX_LABEL, width));
  const space = width - label.length - 1;
  return { label, hint: space < 4 ? "" : cutStart(hintOf(item), space) };
}

interface Size {
  width: number;
  /** The rows inside the frame. */
  rows: number;
}

/**
 * Where a box with a frame goes below or above a word inside the panel, or null if the panel is too small. It goes to the
 * preferred side if it fits there. `word` is the first cell of the word, on the screen.
 */
export function placeAtWord(word: { x: number; y: number }, panel: Box, { width, rows }: Size, prefers: "above" | "below" = "below"): ListPlace | null {
  const inner = { x: panel.x + 1, y: panel.y + 1, width: panel.width - BORDER, height: panel.height - BORDER };
  const above = word.y - inner.y;
  const below = inner.height - above - 1;
  const wanted = rows + BORDER;
  const [preferred, other] = prefers === "below" ? [below, above] : [above, below];
  const isPreferred = preferred >= wanted || preferred >= other;
  const isBelow = isPreferred === (prefers === "below");
  const height = Math.min(wanted, isBelow ? below : above);
  if (height <= BORDER) return null;
  const fitting = Math.min(width, inner.width);
  return {
    top: isBelow ? above + 1 : above - height,
    left: Math.max(0, Math.min(word.x - inner.x - LEFT_OF_LABEL, inner.width - fitting)),
    width: fitting,
    height,
  };
}
