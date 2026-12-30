import type { SearchOptions } from "./search-options";

const WORD = { unicode: "[\\p{L}\\p{M}\\p{N}_]", plain: "\\w" };

function sourceOf({ query, matchWord, useRegExp }: SearchOptions, word: string): string {
  const source = useRegExp ? `(?:${query})` : query.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
  if (!matchWord) return source;
  // A query such as "foo(" ends with a character that is no part of a word, so anything may follow it.
  const isWord = new RegExp(word, "u");
  const start = useRegExp || isWord.test([...query][0]) ? `(?<!${word})` : "";
  const end = useRegExp || isWord.test([...query].at(-1)!) ? `(?!${word})` : "";
  return start + source + end;
}

/** The expression that finds the query. Throws if the user's own regular expression is broken. */
export function searchExpression(options: SearchOptions): RegExp {
  // Checked alone, because a lone ")" would close the group that is put around it.
  if (options.useRegExp) checkSyntax(options.query);
  const flags = options.matchCase ? "g" : "gi";
  try {
    return new RegExp(sourceOf(options, WORD.unicode), `${flags}u`);
  } catch {
    // Without "u", escapes that are not needed are allowed, such as \- or \".
    return new RegExp(sourceOf(options, WORD.plain), flags);
  }
}

function checkSyntax(source: string): void {
  try {
    new RegExp(source, "u");
  } catch {
    new RegExp(source);
  }
}
