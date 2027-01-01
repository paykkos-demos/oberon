import type { Highlighter, TokenLine } from "ts-syntax-highlighter";
import { toLines, toParts, type Part } from "./parts";
import { scanMarkup } from "./scan-markup";
import type { EmbeddedCode } from "./scan-template";

export type Tokenize = (highlighter: Highlighter, source: string, language: string) => TokenLine[];

/** Highlights the code inside of a file with its own language. */
export function embeddedParts(highlighter: Highlighter, source: string, embedded: EmbeddedCode[], tokenize: Tokenize): Part[] {
  return embedded.flatMap(({ start, end, language }) => {
    const text = source.slice(start, end);
    return toParts(tokenize(highlighter, text, language), text, start);
  });
}

/** Highlights HTML, XML, Vue or Svelte. `tokenize` highlights the scripts, styles and expressions inside. */
export function tokenizeMarkup(highlighter: Highlighter, source: string, language: string, tokenize: Tokenize): TokenLine[] {
  const { parts, embedded } = scanMarkup(source, language);
  const code = embeddedParts(highlighter, source, embedded, tokenize);
  return toLines(source, [...parts, ...code].sort((a, b) => a.start - b.start));
}
