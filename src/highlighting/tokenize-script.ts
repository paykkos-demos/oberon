import { findLanguage, type Highlighter, type TokenLine } from "ts-syntax-highlighter";
import { tagSyntax } from "./languages";
import { overlay, toLines, toParts, type Part } from "./parts";
import { ScriptScanner } from "./scan-script";
import { REGEXP_SCOPE } from "./token-style";

/** Replaces the parts with spaces, so the library only sees code. Line breaks and offsets stay. */
export function blank(source: string, parts: Part[]): string {
  let result = "";
  let index = 0;
  for (const { start, end, type } of parts) {
    // Without an end of the code in `{a} (b)`, `a` would look like a call.
    const isEnd = type === "operator" && source[start] === "}";
    result += source.slice(index, start) + (isEnd ? ";" : source.slice(start, end).replace(/[^\r\n]/g, " "));
    index = end;
  }
  return result + source.slice(index);
}

/** Adds a scope to the parts of regular expressions. Both lists are in order. */
export function markRegexps(parts: Part[], regexps: ScriptScanner["regexps"]): Part[] {
  let next = 0;
  return parts.map((part) => {
    while (next < regexps.length && regexps[next].end <= part.start) next++;
    const isInside = next < regexps.length && part.start >= regexps[next].start;
    return isInside ? { ...part, scopes: [...(part.scopes ?? []), REGEXP_SCOPE] } : part;
  });
}

/** Highlights JavaScript or TypeScript, including JSX and the code inside template literals. */
export function tokenizeScript(highlighter: Highlighter, source: string, language: string): TokenLine[] {
  const { parts, regexps } = new ScriptScanner(source, tagSyntax(language) === "script").scan();
  const id = findLanguage(language)?.id ?? language;
  const code = highlighter.highlightSync(blank(source, parts), id).tokens;
  return toLines(source, overlay(markRegexps(toParts(code, source), regexps), parts.filter(({ type }) => type !== "stray")));
}
