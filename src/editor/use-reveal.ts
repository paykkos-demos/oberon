import { useEffect, type RefObject } from "react";
import { useLatest } from "../shared/use-latest";
import type { Reveal } from "./editor-store";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import { columnOf } from "./text-positions";

const LINES_ABOVE = 1 / 3;

interface RevealOptions {
  textareaRef: RefObject<IndependentScrollEditor | null>;
  loadedPathRef: RefObject<string | null>;
  reveal: Reveal | null;
  onRevealed: () => void;
}

export function useReveal({ textareaRef, loadedPathRef, reveal, onRevealed }: RevealOptions): void {
  const onRevealedRef = useLatest(onRevealed);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!reveal || !textarea || loadedPathRef.current !== reveal.path) return;

    const lines = textarea.plainText.split("\n");
    const row = Math.min(reveal.position.line, lines.length - 1);
    textarea.showLine(row);
    const rowInView = textarea.rowOf(row);
    const column = columnOf(textarea, lines[row], reveal.position.character);
    const end = columnOf(textarea, lines[row], reveal.position.character + (reveal.length ?? 0));
    const { offsetY, width, height } = textarea.editorView.getViewport();
    const isVisible = rowInView >= offsetY && rowInView < offsetY + height;

    textarea.releaseViewport();
    textarea.clearSelection();
    textarea.setCursor(row, column);
    if (end > column) {
      const start = textarea.editBuffer.positionToOffset(row, column);
      textarea.setSelection(start, start + end - column);
    }
    textarea.restoreScroll(
      column < width ? 0 : column - Math.floor(width / 2),
      isVisible ? offsetY : rowInView - Math.floor(height * LINES_ABOVE),
    );
    onRevealedRef.current();
  }, [loadedPathRef, onRevealedRef, reveal, textareaRef]);
}
