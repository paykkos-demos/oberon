import { useEffect, type RefObject } from "react";
import type { HistoryElement } from "./report-edit";
import { changedPart, type EditCarets, type HistoryStep, type RestoredText } from "./undo-history";
import { useLatest } from "./use-latest";

interface EditHistoryOptions {
  textareaRef: RefObject<HistoryElement | null>;
  loadedPathRef: RefObject<string | null>;
  isEmpty: boolean;
  content: string;
  restored: RestoredText | null;
  onContent: (content: string, carets: EditCarets) => void;
  onHistoryStep: (step: HistoryStep) => void;
  /** After the text and the caret are back. */
  onRestored: () => void;
}

const isAscii = (char: string | undefined) => char === undefined || char < "\x80";

/** Changes only the part that differs, so the other lines keep their colors until the next repaint. */
export function applyText(textarea: HistoryElement, text: string): void {
  const old = textarea.plainText;
  if (old === text) return;
  let { start, oldEnd, end } = changedPart(old, text);
  // Characters such as emoji consist of several parts, and must not be cut.
  while (start > 0 && !(isAscii(old[start - 1]) && isAscii(old[start]) && isAscii(text[start]))) start--;
  while (oldEnd < old.length && !(isAscii(old[oldEnd]) && isAscii(old[oldEnd - 1]) && isAscii(text[end - 1]))) {
    oldEnd++;
    end++;
  }
  const { editBuffer } = textarea;
  const from = editBuffer.offsetToPosition(editBuffer.stringIndexToCellOffset(start));
  const to = editBuffer.offsetToPosition(editBuffer.stringIndexToCellOffset(oldEnd));
  if (from && to) {
    if (oldEnd > start) editBuffer.deleteRange(from.row, from.col, to.row, to.col);
    editBuffer.setCursor(from.row, from.col);
    if (end > start) editBuffer.insertText(text.slice(start, end));
  }
  if (textarea.plainText !== text) editBuffer.setText(text);
}

/** Reports edits with their carets, and shows the text that undo or redo brought back. */
export function useEditHistory(options: EditHistoryOptions): void {
  const { textareaRef, loadedPathRef, isEmpty, content, restored } = options;
  const latest = useLatest(options);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.onEdit = (text, carets) => latest.current.onContent(text, carets);
    textarea.onHistoryStep = (step) => latest.current.onHistoryStep(step);
  }, [isEmpty, latest, textareaRef]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!restored || !textarea || loadedPathRef.current !== restored.path) return;
    textarea.clearSelection();
    applyText(textarea, content);
    textarea.setCursor(restored.caret.row, restored.caret.col);
    latest.current.onRestored();
  }, [content, latest, loadedPathRef, restored, textareaRef]);
}
