import type { Highlighter, Token, TokenLine } from "ts-syntax-highlighter";
import { findTemplates, type TemplateRange } from "./find-templates";

const TOKEN_TYPES = { text: "template", delimiter: "operator" } as const;

/** Replaces the ranges with spaces, so the library only sees code. Line breaks and offsets stay. */
function blank(source: string, ranges: TemplateRange[]): string {
  let result = "";
  let index = 0;
  for (const { start, end } of ranges) {
    result += source.slice(index, start) + source.slice(start, end).replace(/[^\r\n]/g, " ");
    index = end;
  }
  return result + source.slice(index);
}

/** Highlights JavaScript or TypeScript, including the code inside template literals. */
export function tokenizeScript(highlighter: Highlighter, source: string, language: string): TokenLine[] {
  const ranges = findTemplates(source);
  const code = highlighter.highlightSync(blank(source, ranges), language).tokens;
  if (ranges.length === 0) return code;

  const lines = source.split("\n");
  let lineStart = 0;
  let next = 0;

  return lines.map((text, i) => {
    const lineEnd = lineStart + text.length;
    const tokens: Token[] = [];
    const add = (token: Token, from: number, to: number) => {
      if (to > from) tokens.push({ ...token, content: text.slice(from, to), line: i + 1, offset: from });
    };
    const codeTokens = code[i]?.tokens ?? [];
    let column = 0;
    /** Adds the code tokens between `column` and `end`, cut where a template part starts or ends. */
    const addCode = (end: number) => {
      for (const token of codeTokens) {
        add(token, Math.max(column, token.offset), Math.min(end, token.offset + token.content.length));
      }
    };

    while (next < ranges.length && ranges[next].start <= lineEnd) {
      const { start, end, kind } = ranges[next];
      const from = Math.max(0, start - lineStart);
      const to = Math.min(text.length, end - lineStart);
      if (kind !== "stray") {
        addCode(from);
        add({ type: TOKEN_TYPES[kind], content: "", scopes: [], line: 0, offset: 0 }, from, to);
        column = to;
      }
      if (end > lineEnd) break;
      next++;
    }
    addCode(text.length);
    lineStart = lineEnd + 1;
    return { line: i + 1, tokens };
  });
}
