import type { Suggestion } from "../language/suggestion";

/** Such as the `g`, the `B` and the `A` in `getBoundsAt`, or the `R` in `GPURender`. */
function isWordStart(text: string, index: number): boolean {
  if (index === 0 || /[^\p{L}\p{N}]/u.test(text[index - 1])) return true;
  return /\p{Lu}/u.test(text[index]) && (!/\p{Lu}/u.test(text[index - 1]) || /\p{Ll}/u.test(text[index + 1] ?? ""));
}

/**
 * Whether the typed letters are parts of words in the text, in this order, such as `gba` or `getat` for `getBoundsAt`.
 * `at` is the place behind the last match. The next letter is there, or starts a later word.
 */
function hasWordParts(text: string, typed: string, at = -1): boolean {
  if (typed === "") return true;
  const isNext = (index: number) => text[index]?.toLowerCase() === typed[0];
  if (at >= 0 && isNext(at) && hasWordParts(text, typed.slice(1), at + 1)) return true;
  for (let i = Math.max(0, at); i < text.length; i++) {
    if (isNext(i) && isWordStart(text, i) && hasWordParts(text, typed.slice(1), i + 1)) return true;
  }
  return false;
}

/** How well a text fits what was typed. Lower is better, and null is not at all. */
function rankOf(text: string, word: string): number | null {
  if (text === word) return 0;
  if (text.startsWith(word)) return 1;
  const [lower, lowerWord] = [text.toLowerCase(), word.toLowerCase()];
  if (lower.startsWith(lowerWord)) return 2;
  return hasWordParts(text, lowerWord) ? 3 : null;
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The suggestions that fit the text before the caret, the best first. */
export function rankSuggestions(items: readonly Suggestion[], text: string, caret: number): Suggestion[] {
  const ranked = items.flatMap((item) => {
    const rank = rankOf(item.filterText, text.slice(item.from, caret));
    return rank === null ? [] : [{ item, rank }];
  });
  ranked.sort(
    (a, b) => a.rank - b.rank || compare(a.item.sortText, b.item.sortText) || compare(a.item.label, b.item.label),
  );
  return ranked.map(({ item }) => item);
}
