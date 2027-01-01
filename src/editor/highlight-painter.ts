import type { Highlighter, Token } from "ts-syntax-highlighter";
import { findBrackets, type BracketPairs } from "../highlighting/find-brackets";
import { findFolds, type Fold } from "../highlighting/find-folds";
import { tokenStyleId } from "../highlighting/token-style";
import { tokenizeSource } from "../highlighting/tokenize";
import { hasLinks, linksInLine } from "./editor-links";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";

export interface PaintedSpan {
  start: number;
  end: number;
  styleId: number;
  priority?: number;
  hlRef: number;
}

const LINK_PRIORITY = 1;
const SINGLE_COLUMNS = /^[ -~]*$/;
/** Marks what is painted here, so that a repaint leaves hovered links, tag names and brackets alone. */
const PAINTED_REF = 3;

export type PaintedLine = PaintedSpan[];

/** The columns of a text. Measuring is slow, and most lines have one column per character. */
const widthIn = (textarea: IndependentScrollEditor, line: string, text: string) =>
  SINGLE_COLUMNS.test(line) ? text.length : textarea.editBuffer.measureText(text);

/** The colors of a line, from its tokens. */
export function spansOf(
  textarea: IndependentScrollEditor,
  line: string,
  tokens: readonly Token[],
  resolveStyleId: (styleName: string) => number | null,
): PaintedLine {
  return tokens.flatMap((token) => {
    if (token.content.length === 0) return [];
    const styleId = tokenStyleId(token, resolveStyleId);
    if (styleId === null) return [];
    const start = widthIn(textarea, line, line.slice(0, token.offset));
    return [{ start, end: start + widthIn(textarea, line, token.content), styleId, hlRef: PAINTED_REF }];
  });
}

export function paintHighlights(
  textarea: IndependentScrollEditor,
  highlighter: Highlighter,
  filetype: string,
  resolveStyleId: (styleName: string) => number | null,
): { lines: PaintedLine[]; brackets: BracketPairs; folds: Fold[] } {
  const source = textarea.plainText;
  const lines = source.split("\n");
  const painted: PaintedLine[] = lines.map(() => []);

  textarea.removeHighlightsByRef(PAINTED_REF);

  const tokenLines = tokenizeSource(highlighter, source, filetype);
  for (const { line: lineNumber, tokens } of tokenLines) {
    const lineIndex = lineNumber - 1;
    const line = lines[lineIndex];
    if (line === undefined) continue;
    for (const span of spansOf(textarea, line, tokens, resolveStyleId)) {
      textarea.addHighlight(lineIndex, span);
      painted[lineIndex]?.push(span);
    }
  }

  const linkStyleId = hasLinks(filetype) ? resolveStyleId("markup.link.url") : null;
  if (linkStyleId !== null) {
    lines.forEach((line, lineIndex) => {
      for (const { start, end } of linksInLine(textarea, line, lineIndex)) {
        const span = { start, end, styleId: linkStyleId, priority: LINK_PRIORITY, hlRef: PAINTED_REF };
        textarea.addHighlight(lineIndex, span);
        painted[lineIndex]?.push(span);
      }
    });
  }
  const brackets = findBrackets(source, tokenLines);
  return { lines: painted, brackets, folds: findFolds(source, tokenLines, brackets, filetype) };
}

export function repaintLines(textarea: IndependentScrollEditor, lines: PaintedLine[]): void {
  lines.forEach((spans, lineIndex) => {
    for (const span of spans) textarea.addHighlight(lineIndex, span);
  });
}
