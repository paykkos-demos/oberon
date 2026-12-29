/**
 * Turns a buffer into the tokens the editor paints: the highlighter's own output
 * for code, and a corrected version of it for Markdown. See
 * `docs/markdown-highlighting.md`.
 */
import { findLanguage, type Highlighter, type Token, type TokenLine } from "ts-syntax-highlighter";

const FENCE_SCOPES = ["text.html.markdown", "markup.fenced_code.block.markdown"];
const FENCE = /^\s*(`{3,}|~{3,})\s*([\w+#-]*)/;
const TABLE_ROW = /^\s*\|/;
const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s/;
/** A line that is never the continuation of the paragraph above it. */
const BLOCK_START = /^\s*(?:$|#{1,6}\s|[-*+]\s|\d+[.)]\s|>|\||=+\s*$|(?:[-*_]\s*){3,}$)/;

/** Tokenize a buffer, line by line. Offsets are UTF-16 columns on their line. */
export function tokenizeSource(highlighter: Highlighter, source: string, language: string): TokenLine[] {
  if (findLanguage(language)?.id === "markdown") return tokenizeMarkdown(highlighter, source);
  return highlighter.highlightSync(source, language).tokens;
}

function tokenizeMarkdown(highlighter: Highlighter, source: string): TokenLine[] {
  const lines = source.split("\n");
  const tokens: Token[][] = lines.map(() => []);
  /** Runs of lines the highlighter sees as one line each. */
  const runs: Array<{ first: number; text: string }> = [];
  let inParagraph = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const fence = FENCE.exec(line);
    if (fence) {
      const end = fenceEnd(lines, i, fence[1]!);
      const body = lines.slice(i + 1, end);
      const inner = findLanguage(fence[2]!.toLowerCase());
      const code = inner ? tokenizeSource(highlighter, body.join("\n"), inner.id) : null;
      for (let n = i; n <= Math.min(end, lines.length - 1); n++) {
        const isBody = n > i && n < end;
        tokens[n] =
          isBody && code
            ? (code[n - i - 1]?.tokens ?? [])
            : [{ type: "text", content: lines[n]!, scopes: FENCE_SCOPES, line: n + 1, offset: 0 }];
      }
      i = end;
      inParagraph = false;
      continue;
    }

    // The highlighter matches one line at a time, so join a wrapped paragraph with
    // spaces. Each space stands in for a newline, which keeps every offset valid.
    if (inParagraph && !BLOCK_START.test(line)) {
      runs[runs.length - 1]!.text += ` ${line}`;
      continue;
    }
    // It also takes a table row as a single token. Hiding the leading pipe behind a
    // plain character makes it look inside the cells.
    runs.push({ first: i, text: TABLE_ROW.test(line) ? line.replace("|", ".") : line });
    inParagraph = LIST_ITEM.test(line) || !BLOCK_START.test(line);
  }

  const highlighted = highlighter.highlightSync(runs.map((run) => run.text).join("\n"), "markdown").tokens;
  for (const { line, tokens: runTokens } of highlighted) {
    const run = runs[line - 1];
    if (run) splitRun(run.first, runTokens, lines, tokens);
  }
  return tokens.map((lineTokens, i) => ({ line: i + 1, tokens: lineTokens }));
}

/** The index of the line that closes a fence, or the line count if none does. */
function fenceEnd(lines: string[], open: number, marker: string): number {
  for (let i = open + 1; i < lines.length; i++) {
    const text = lines[i]!.trim();
    if (text.length >= marker.length && text === marker[0]!.repeat(text.length)) return i;
  }
  return lines.length;
}

/** Hand the tokens of a joined run back to the lines they came from. */
function splitRun(first: number, runTokens: Token[], lines: string[], out: Token[][]): void {
  let index = first;
  let lineStart = 0;
  for (const token of runTokens) {
    const end = token.offset + token.content.length;
    while (index < lines.length) {
      const line = lines[index]!;
      const from = Math.max(token.offset, lineStart) - lineStart;
      const to = Math.min(end - lineStart, line.length);
      if (to > from) {
        out[index]!.push({ ...token, content: line.slice(from, to), line: index + 1, offset: from });
      }
      // Stay on this line until a token reaches past its end.
      if (end <= lineStart + line.length) break;
      lineStart += line.length + 1;
      index++;
    }
  }
}
