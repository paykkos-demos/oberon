import type { TokenLine } from "ts-syntax-highlighter";
import type { Fold } from "./find-folds";
import { tokenStyleName } from "./token-style";

const TAB_SIZE = 4;
const HEADING = /^ {0,3}(#{1,6})(?:\s|$)/;
const FENCE = /^\s*(`{3,}|~{3,})/;

/** The end of a tag with attributes on lines of their own. Its block starts at the line with the name. */
const TAG_END = /^\s*\/?>\s*$/;

const isBlank = (line: string) => line.trim() === "";

function indentOf(line: string): number {
  let width = 0;
  for (const char of line) {
    if (char === "\t") width += TAB_SIZE - (width % TAB_SIZE);
    else if (char === " ") width++;
    else break;
  }
  return width;
}

/** Every line with deeper lines below it, as in Python and YAML. Empty lines at the end of a block are not part of it. */
export function indentFolds(lines: string[]): Fold[] {
  const folds: Fold[] = [];
  const open: Array<{ line: number; indent: number }> = [];
  let last = 0;
  const closeDownTo = (indent: number) => {
    for (let top = open.at(-1); top && top.indent >= indent; top = open.at(-1)) {
      open.pop();
      if (last > top.line && !TAG_END.test(lines[top.line])) folds.push({ start: top.line, end: last });
    }
  };
  lines.forEach((text, line) => {
    if (isBlank(text)) return;
    const indent = indentOf(text);
    closeDownTo(indent);
    open.push({ line, indent });
    last = line;
  });
  closeDownTo(0);
  return folds;
}

/** Comments of several lines, and several lines with a comment each. */
export function commentFolds(lines: string[], tokenLines: TokenLine[]): Fold[] {
  const folds: Fold[] = [];
  let start = -1;
  for (let line = 0; line <= lines.length; line++) {
    const tokens = (tokenLines[line]?.tokens ?? []).filter(({ content }) => !isBlank(content));
    const isComment = tokens.length > 0 && tokens.every((token) => tokenStyleName(token) === "comment");
    if (isComment) {
      if (start === -1) start = line;
    } else {
      if (start !== -1 && line - 1 > start) folds.push({ start, end: line - 1 });
      start = -1;
    }
  }
  return folds;
}

/** The sections and code blocks of Markdown. A section ends before the next heading of its level or above. */
export function headingFolds(lines: string[]): Fold[] {
  const folds: Fold[] = [];
  const open: Array<{ line: number; level: number }> = [];
  let fence: { line: number; marker: string } | null = null;
  let last = 0;
  const closeDownTo = (level: number) => {
    for (let top = open.at(-1); top && top.level >= level; top = open.at(-1)) {
      open.pop();
      if (last > top.line) folds.push({ start: top.line, end: last });
    }
  };
  lines.forEach((text, line) => {
    const marker = FENCE.exec(text)?.[1];
    const level = fence ? undefined : HEADING.exec(text)?.[1].length;
    if (fence) {
      if (marker?.startsWith(fence.marker) && text.trim() === marker) {
        folds.push({ start: fence.line, end: line });
        fence = null;
      }
    } else if (marker) fence = { line, marker };
    if (level) {
      closeDownTo(level);
      open.push({ line, level });
    }
    if (!isBlank(text)) last = line;
  });
  closeDownTo(0);
  return folds;
}
