import type { CaretPosition } from "../shared/undo-history";
import type { IndentDirection } from "./indent-keys";
import { indentAfter, shiftedIndent, type IndentStyle } from "./indentation";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import { columnOf } from "./text-positions";

const START: CaretPosition = { row: 0, col: 0 };

/** The selection as rows and columns, or the caret twice. */
function selectedRange(textarea: IndependentScrollEditor): { start: CaretPosition; end: CaretPosition } {
  const { editBuffer, logicalCursor } = textarea;
  const selection = textarea.getSelection();
  if (!selection) return { start: logicalCursor, end: logicalCursor };
  return {
    start: editBuffer.offsetToPosition(selection.start) ?? START,
    end: editBuffer.offsetToPosition(selection.end) ?? logicalCursor,
  };
}

/** Moves whole lines. The caret and the selection stay at their text. */
function shiftLines(textarea: IndependentScrollEditor, lines: string[], direction: IndentDirection, style: IndentStyle): void {
  const { editBuffer } = textarea;
  const hasSelection = textarea.hasSelection();
  const { start, end } = selectedRange(textarea);
  const caret = textarea.logicalCursor;
  // A selection that ends before the first character of a line does not contain that line.
  const last = end.row > start.row && end.col === 0 ? end.row - 1 : end.row;
  /** By how many cells the text of a line moved. */
  const moved = new Map<number, number>();
  for (let row = start.row; row <= last; row++) {
    const line = lines[row];
    if (line === "" && last > start.row) continue;
    const old = /^[ \t]*/.exec(line)?.[0] ?? "";
    const next = shiftedIndent(line, direction, style);
    let kept = 0;
    while (kept < old.length && old[kept] === next[kept]) kept++;
    const from = columnOf(textarea, old, kept);
    const width = columnOf(textarea, old, old.length);
    // Only what differs, so that the line keeps its colors until the next repaint.
    if (width > from) editBuffer.deleteRange(row, from, row, width);
    if (next.length > kept) {
      editBuffer.setCursor(row, from);
      editBuffer.insertText(next.slice(kept));
    }
    moved.set(row, columnOf(textarea, next, next.length) - width);
  }
  const follow = ({ row, col }: CaretPosition, isSelected: boolean): CaretPosition => {
    // A selection from the start of a line still starts there.
    return { row, col: isSelected && col === 0 ? 0 : Math.max(0, col + (moved.get(row) ?? 0)) };
  };
  const to = follow(caret, hasSelection);
  editBuffer.setCursor(to.row, to.col);
  if (hasSelection) {
    const [from, until] = [start, end].map((position) => follow(position, true));
    textarea.keepSelection(editBuffer.positionToOffset(from.row, from.col), editBuffer.positionToOffset(until.row, until.col));
  }
  // The same lines are still there, so folded blocks stay folded.
  if (textarea.folds.length > 0) textarea.restoreFolds(textarea.folds);
}

/** Tab and Shift+Tab, as in VS Code. */
export function indentText(textarea: IndependentScrollEditor, direction: IndentDirection, style: IndentStyle): void {
  const lines = textarea.plainText.split("\n");
  const { start, end } = selectedRange(textarea);
  const line = lines[start.row];
  const isWholeLine = start.col === 0 && end.col > 0 && end.col === columnOf(textarea, line, line.length);
  const movesLines = direction === "out" || end.row > start.row || (textarea.hasSelection() && isWholeLine);
  textarea.edit(() => {
    if (movesLines) shiftLines(textarea, lines, direction, style);
    // Within a line, Tab replaces the selection like any other character.
    else textarea.insertText(indentAfter(textarea.editBuffer.getTextRangeByCoords(start.row, 0, start.row, start.col), style));
  });
}
