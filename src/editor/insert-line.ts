import type { KeyEvent } from "@opentui/core";
import type { IndentStyle } from "./indentation";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import { newLine } from "./new-line";
import { closingIndent, indentOf, lineStart } from "./opening-parts";

const ENTER = new Set(["return", "kpenter", "linefeed"]);

export const isNewLineKey = (key: Pick<KeyEvent, "name" | "ctrl" | "meta" | "super">) =>
  ENTER.has(key.name) && !key.ctrl && !key.meta && !key.super;

/** Replaces a part of the text, and puts the caret behind the new one. */
function replace({ editBuffer }: IndependentScrollEditor, start: number, end: number, text: string): void {
  const from = editBuffer.offsetToPosition(editBuffer.stringIndexToCellOffset(start));
  const to = editBuffer.offsetToPosition(editBuffer.stringIndexToCellOffset(end));
  if (!from || !to) return;
  if (end > start) editBuffer.deleteRange(from.row, from.col, to.row, to.col);
  editBuffer.setCursor(from.row, from.col);
  if (text !== "") editBuffer.insertText(text);
}

/** Enter: the new line gets the indentation that belongs there. */
export function insertLine(textarea: IndependentScrollEditor, filetype: string, style: IndentStyle): void {
  const { editBuffer, plainText, cursorOffset } = textarea;
  const selection = textarea.getSelection() ?? { start: cursorOffset, end: cursorOffset };
  const [from, to] = [selection.start, selection.end].map((offset) => editBuffer.cellOffsetToStringIndex(offset));
  const { start, end, beforeCaret, afterCaret } = newLine(plainText, from, to, filetype, style);
  textarea.edit(() => {
    textarea.clearSelection();
    replace(textarea, start, end, beforeCaret);
    const { row, col } = textarea.logicalCursor;
    if (afterCaret !== "") editBuffer.insertText(afterCaret);
    textarea.setCursor(row, col);
  });
}

/** Before a character such as `}` is typed as the first one of a line: moves the line to where the block starts. */
export function alignClosing(textarea: IndependentScrollEditor, char: string, filetype: string): void {
  if (!/^[)\]}/]$/.test(char) || textarea.hasSelection()) return;
  const text = textarea.plainText.slice(0, textarea.editBuffer.cellOffsetToStringIndex(textarea.cursorOffset));
  const indent = closingIndent(text, char, filetype);
  const start = lineStart(text, text.length);
  const line = text.slice(start);
  if (indent === null || indent === indentOf(line)) return;
  textarea.edit(() => replace(textarea, start, text.length, indent + line.trimStart()));
}
