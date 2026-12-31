import type { Highlighter, TokenLine } from "ts-syntax-highlighter";
import { toLines, toParts } from "./parts";
import { scanMarkup } from "./scan-markup";

type Tokenize = (highlighter: Highlighter, source: string, language: string) => TokenLine[];

/** Highlights HTML, XML or Vue. `tokenize` highlights the scripts and styles inside. */
export function tokenizeMarkup(highlighter: Highlighter, source: string, language: string, tokenize: Tokenize): TokenLine[] {
  const { parts, embedded } = scanMarkup(source, language);
  const code = embedded.flatMap(({ start, end, language: inner }) => {
    const text = source.slice(start, end);
    return toParts(tokenize(highlighter, text, inner), text, start);
  });
  return toLines(source, [...parts, ...code].sort((a, b) => a.start - b.start));
}
