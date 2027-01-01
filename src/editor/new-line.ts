import { shiftedIndent, type IndentStyle } from "./indentation";
import { indentOf, lineStart, openingAtEnd } from "./opening-parts";

/** Replaces the text from `start` to `end`. The caret goes between the two inserted parts. */
export interface NewLine {
  start: number;
  end: number;
  beforeCaret: string;
  afterCaret: string;
}

/** What Enter does when `start` and `end` are the selection, or both the caret. */
export function newLine(text: string, start: number, end: number, filetype: string, style: IndentStyle): NewLine {
  const line = text.slice(lineStart(text, start), start);
  const lineEnd = text.indexOf("\n", end);
  const rest = text.slice(end, lineEnd === -1 ? text.length : lineEnd);
  const indent = indentOf(line);
  // An empty line does not keep its indentation, only the next one gets it.
  if (line === indent && rest.trim() === "") {
    return { start: start - line.length, end: end + rest.length, beforeCaret: `\n${indent}`, afterCaret: "" };
  }
  const opening = openingAtEnd(text.slice(0, start), filetype);
  if (!opening) {
    // The end of a block comment is one column further in than its first line.
    const isCommentEnd = /^\s*\*\/\s*$/.test(line) && indent.endsWith(" ");
    return { start, end, beforeCaret: `\n${isCommentEnd ? indent.slice(0, -1) : indent}`, afterCaret: "" };
  }
  const trimmed = rest.trimStart();
  const isBetween = opening.closing !== null && trimmed.startsWith(opening.closing);
  return {
    start,
    end: end + rest.length - trimmed.length,
    beforeCaret: `\n${shiftedIndent(`${indent}.`, "in", style)}`,
    afterCaret: isBetween ? `\n${indent}` : "",
  };
}
