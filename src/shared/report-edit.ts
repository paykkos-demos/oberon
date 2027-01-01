import type { EditBufferRenderable, PasteEvent, Renderable } from "@opentui/core";
import type { EditCarets, HistoryStep } from "./undo-history";

/** A text element whose undo history is kept in a store, instead of in the element. */
export interface HistoryElement extends EditBufferRenderable {
  /** Called right after a key or a paste changed the text. */
  onEdit: ((text: string, carets: EditCarets) => void) | null;
  /** Called instead of the element's own undo and redo. */
  onHistoryStep: ((step: HistoryStep) => void) | null;
  /** Whether copying without a selection takes the whole line, as in VS Code's editors but not in its small fields. */
  readonly copiesLines: boolean;
  /** Whether the text can only be selected and copied. */
  readonly isReadOnly?: boolean;
  handlePaste: (event: PasteEvent) => void;
  /** Changes the text from outside, such as with a menu, and reports it like a key. */
  edit: (change: () => void) => void;
}

/** All text elements with a caret. */
export const isHistoryElement = (element: Renderable | null | undefined): element is HistoryElement =>
  element != null && "onHistoryStep" in element;

/** Runs something that may change the text, and reports the change with the caret before and after. */
export function reportEdit<T>(element: HistoryElement, edit: () => T): T {
  if (!element.onEdit) return edit();
  const oldText = element.plainText;
  const { row, col } = element.logicalCursor;
  const result = edit();
  const text = element.plainText;
  if (text === oldText) return result;
  const after = element.logicalCursor;
  element.onEdit(text, {
    before: { row, col },
    after: { row: after.row, col: after.col },
    index: element.editBuffer.cellOffsetToStringIndex(after.offset),
  });
  return result;
}
