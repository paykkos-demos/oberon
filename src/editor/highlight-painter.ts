import type { Highlighter } from "ts-syntax-highlighter";
import { tokenStyleId } from "../highlighting/token-style";
import { tokenizeSource } from "../highlighting/tokenize";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";

export interface PaintedSpan {
  start: number;
  end: number;
  styleId: number;
}

export type PaintedLine = PaintedSpan[];

export function paintHighlights(
  textarea: IndependentScrollEditor,
  highlighter: Highlighter,
  filetype: string,
  resolveStyleId: (styleName: string) => number | null,
): PaintedLine[] {
  const source = textarea.plainText;
  const lines = source.split("\n");
  const painted: PaintedLine[] = lines.map(() => []);

  textarea.clearAllHighlights();

  for (const { line: lineNumber, tokens } of tokenizeSource(highlighter, source, filetype)) {
    const lineIndex = lineNumber - 1;
    const line = lines[lineIndex];
    if (line === undefined) continue;
    for (const token of tokens) {
      if (token.content.length === 0) continue;
      const styleId = tokenStyleId(token, resolveStyleId);
      if (styleId === null) continue;
      const start = textarea.editBuffer.measureText(line.slice(0, token.offset));
      const end = start + textarea.editBuffer.measureText(token.content);
      const span = { start, end, styleId };
      textarea.addHighlight(lineIndex, span);
      painted[lineIndex]?.push(span);
    }
  }
  return painted;
}

export function repaintLines(textarea: IndependentScrollEditor, lines: PaintedLine[]): void {
  lines.forEach((spans, lineIndex) => {
    for (const span of spans) textarea.addHighlight(lineIndex, span);
  });
}
