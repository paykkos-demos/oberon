import { useCallback, useEffect, type RefObject } from "react";
import type { ScrollOffset } from "./editor-store";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import type { CaretPosition } from "../shared/undo-history";
import { useLatest } from "../shared/use-latest";

interface TabContentOptions {
  textareaRef: RefObject<IndependentScrollEditor | null>;
  loadedPathRef: RefObject<string | null>;
  activePath: string | null;
  content: string;
  scrollOffsets: Record<string, ScrollOffset>;
  carets: Record<string, CaretPosition>;
  onScrollOffset: (path: string, offset: ScrollOffset) => void;
  onCaret: (path: string, caret: CaretPosition) => void;
  paintFromCache: (path: string, content: string) => void;
}

export function useTabContent(options: TabContentOptions): void {
  const { textareaRef, loadedPathRef, activePath, content } = options;
  const latest = useLatest(options);

  const savePosition = useCallback(() => {
    const path = loadedPathRef.current;
    const textarea = textareaRef.current;
    if (path === null || !textarea) return;
    const { offsetX, offsetY } = textarea.editorView.getViewport();
    const { row, col } = textarea.logicalCursor;
    latest.current.onScrollOffset(path, { x: offsetX, y: offsetY });
    latest.current.onCaret(path, { row, col });
  }, [latest, loadedPathRef, textareaRef]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea || activePath === loadedPathRef.current) return;

    savePosition();
    textarea.releaseViewport();
    textarea.editBuffer.setText(content);
    loadedPathRef.current = activePath;
    if (activePath === null) return;

    const { carets, scrollOffsets, paintFromCache } = latest.current;
    const caret = carets[activePath];
    if (caret) textarea.setCursor(caret.row, caret.col);
    const scroll = scrollOffsets[activePath];
    if (scroll) textarea.restoreScroll(scroll.x, scroll.y);
    paintFromCache(activePath, content);
  }, [activePath, content, latest, loadedPathRef, savePosition, textareaRef]);

  useEffect(() => savePosition, [savePosition]);
}
