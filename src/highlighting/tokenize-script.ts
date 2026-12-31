import { findLanguage, type Highlighter, type TokenLine } from "ts-syntax-highlighter";
import { tagSyntax } from "./languages";
import { overlay, toLines, toParts, type Part } from "./parts";
import { ScriptScanner } from "./scan-script";

/** Replaces the parts with spaces, so the library only sees code. Line breaks and offsets stay. */
function blank(source: string, parts: Part[]): string {
  let result = "";
  let index = 0;
  for (const { start, end } of parts) {
    result += source.slice(index, start) + source.slice(start, end).replace(/[^\r\n]/g, " ");
    index = end;
  }
  return result + source.slice(index);
}

/** Highlights JavaScript or TypeScript, including JSX and the code inside template literals. */
export function tokenizeScript(highlighter: Highlighter, source: string, language: string): TokenLine[] {
  const { parts } = new ScriptScanner(source, tagSyntax(language) === "script");
  const id = findLanguage(language)?.id ?? language;
  const code = highlighter.highlightSync(blank(source, parts), id).tokens;
  return toLines(source, overlay(toParts(code, source), parts.filter(({ type }) => type !== "stray")));
}
