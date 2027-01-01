import { wordStart, type Suggestions } from "./suggestion";

const WORD = /[\p{L}_$][\p{L}\p{N}_$]*/gu;
const HYPHENATED_WORD = /[\p{L}_$][\p{L}\p{N}_$-]*/gu;
/** In these languages, names can have hyphens. */
const HYPHENATED = new Set(["css", "scss", "sass", "less", "stylus", "html", "xml", "vue", "svelte", "astro"]);
/** Longer texts would stop the typing for a moment. */
const MAX_LENGTH = 1_000_000;

/** The words of these texts, for languages without a server. `text` is the one with the caret. */
export function suggestWords(text: string, caret: number, others: readonly string[], language: string): Suggestions {
  const withHyphens = HYPHENATED.has(language);
  const from = wordStart(text, caret, withHyphens);
  const words = new Set<string>();
  // Without the word at the caret, which would suggest itself.
  for (const part of [text.slice(0, from), text.slice(caret).replace(/^[\p{L}\p{N}_$-]+/u, ""), ...others]) {
    if (part.length > MAX_LENGTH) continue;
    for (const [word] of part.matchAll(withHyphens ? HYPHENATED_WORD : WORD)) if (word.length > 1) words.add(word);
  }
  return {
    from,
    items: [...words].map((word) => ({ label: word, kind: "text", insertText: word, from, filterText: word, sortText: word })),
    isIncomplete: false,
    findImports: () => Promise.resolve([]),
  };
}
