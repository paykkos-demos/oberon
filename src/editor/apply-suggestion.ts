import type { TextEdit } from "../language/suggestion";
import { applyText } from "../shared/use-edit-history";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";

/** Moves a change of an old text to the current one, or returns null if that place was edited since. */
export function moveEdit(edit: TextEdit, old: string, text: string): TextEdit | null {
  if (text.startsWith(old.slice(0, edit.end))) return edit;
  const rest = old.slice(edit.start);
  const by = text.length - old.length;
  return edit.start + by >= 0 && text.slice(edit.start + by) === rest ? { ...edit, start: edit.start + by, end: edit.end + by } : null;
}

export function caretIndex(textarea: IndependentScrollEditor): number {
  return textarea.editBuffer.cellOffsetToStringIndex(textarea.logicalCursor.offset);
}

/** Makes changes that do not overlap, as one step of undo. The caret stays at its text, or goes behind a change around it. */
export function applyEdits(textarea: IndependentScrollEditor, edits: readonly TextEdit[]): void {
  textarea.edit(() => {
    let caret = caretIndex(textarea);
    // From the end, so that the places of the others stay right. An import can be right before the word, and goes last.
    // One by one, so that the lines between them keep their colors.
    for (const { start, end, text } of edits.toSorted((a, b) => b.start - a.start || b.end - a.end)) {
      const old = textarea.plainText;
      applyText(textarea, old.slice(0, start) + text + old.slice(end));
      if (caret >= end) caret += text.length - (end - start);
    }
    const { editBuffer } = textarea;
    const position = editBuffer.offsetToPosition(editBuffer.stringIndexToCellOffset(caret));
    if (position) textarea.setCursor(position.row, position.col);
  });
}
