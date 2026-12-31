import { decodePasteBytes, PasteEvent, type CliRenderer } from "@opentui/core";
import { readClipboard, writeClipboard } from "./clipboard";
import type { HistoryElement } from "./report-edit";

/** The line that was copied without a selection. Pasting it adds a line, wherever the caret is in its own. */
let copiedLine: string | null = null;

function copyText(text: string, isLine: boolean): void {
  copiedLine = isLine ? text : null;
  void writeClipboard(text);
}

/** The line of the caret, as indexes in the text. `end` is after its line break. */
function caretLine({ plainText, editBuffer, cursorOffset }: HistoryElement) {
  const caret = editBuffer.cellOffsetToStringIndex(cursorOffset);
  const start = caret === 0 ? 0 : plainText.lastIndexOf("\n", caret - 1) + 1;
  const lineBreak = plainText.indexOf("\n", caret);
  const isLast = lineBreak === -1;
  const end = isLast ? plainText.length : lineBreak + 1;
  return { start, end, isLast, text: isLast ? `${plainText.slice(start)}\n` : plainText.slice(start, end) };
}

function deleteText({ editBuffer }: HistoryElement, start: number, end: number): void {
  const from = editBuffer.offsetToPosition(editBuffer.stringIndexToCellOffset(start));
  const to = editBuffer.offsetToPosition(editBuffer.stringIndexToCellOffset(end));
  if (from && to) editBuffer.deleteRange(from.row, from.col, to.row, to.col);
}

/** Copies the selection, or the line of the caret. */
export function copyFrom(element: HistoryElement): void {
  if (element.hasSelection()) copyText(element.getSelectedText(), false);
  else if (element.copiesLines) copyText(caretLine(element).text, true);
}

export function cutFrom(element: HistoryElement): void {
  copyFrom(element);
  if (element.hasSelection()) {
    element.edit(() => element.deleteSelection());
  } else if (element.copiesLines) {
    const { start, end, isLast } = caretLine(element);
    // The last line has no line break of its own, so the one before it goes.
    element.edit(() => deleteText(element, isLast ? Math.max(0, start - 1) : start, end));
  }
}

export async function pasteInto(element: HistoryElement): Promise<void> {
  const text = await readClipboard();
  if (text !== "" && !element.isDestroyed) element.handlePaste(new PasteEvent(new TextEncoder().encode(text)));
}

/** Pastes a line that was copied without a selection above the line of the caret. Returns whether it did. */
export function pasteLine(element: HistoryElement, event: PasteEvent): boolean {
  if (copiedLine === null || element.hasSelection()) return false;
  // Terminals send line breaks in different ways.
  if (decodePasteBytes(event.bytes).replace(/\r\n?/g, "\n") !== copiedLine) return false;
  const { row, col } = element.logicalCursor;
  element.setCursor(row, 0);
  element.insertText(copiedLine);
  element.setCursor(row + 1, col);
  return true;
}

/** Leaves the caret and the scroll position alone, as in VS Code. */
export function selectAllOf(element: HistoryElement): void {
  const end = element.editBuffer.stringIndexToCellOffset(element.plainText.length);
  if (end > 0) element.setSelection(0, end);
}

/** Places the caret for a menu, like a click. A selection stays if the pointer is on it. */
export function placeCaret(renderer: CliRenderer, element: HistoryElement, x: number, y: number): void {
  const selection = element.getSelection();
  renderer.startSelection(element, x, y);
  renderer.updateSelection(element, x, y, { finishDragging: true });
  const { cursorOffset } = element;
  if (selection && cursorOffset >= selection.start && cursorOffset < selection.end) {
    element.setSelection(selection.start, selection.end);
  }
}
