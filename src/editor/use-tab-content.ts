import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { Fold } from "../highlighting/find-folds";
import type { ScrollOffset } from "./editor-store";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import type { CaretPosition } from "../shared/undo-history";
import { useLatest } from "../shared/use-latest";

interface TabContentOptions {
  textareaRef: RefObject<IndependentScrollEditor | null>;
  loadedPathRef: RefObject<string | null>;
  activePath: string | null;
  activeId: number | undefined;
  content: string;
  scrollOffsets: Record<string, ScrollOffset>;
  carets: Record<string, CaretPosition>;
  folds: Record<string, readonly Fold[]>;
  onScrollOffset: (path: string, offset: ScrollOffset) => void;
  onCaret: (path: string, caret: CaretPosition) => void;
  paintLoaded: (path: string, content: string) => void;
}

export function useTabContent(options: TabContentOptions): void {
  const { textareaRef, loadedPathRef, activePath, activeId, content } = options;
  const latest = useLatest(options);
  const loadedIdRef = useRef<number | undefined>(undefined);

  const savePosition = useCallback(() => {
    const path = loadedPathRef.current;
    const textarea = textareaRef.current;
    if (path === null || !textarea) return null;
    const { offsetX, offsetY } = textarea.editorView.getViewport();
    const { row, col } = textarea.logicalCursor;
    const position = { scroll: { x: offsetX, y: offsetY }, caret: { row, col } };
    latest.current.onScrollOffset(path, position.scroll);
    latest.current.onCaret(path, position.caret);
    return position;
  }, [latest, loadedPathRef, textareaRef]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const isSameTab = activeId !== undefined && activeId === loadedIdRef.current;
    // The file was read again, such as after a switch to another branch.
    const isReload = activePath !== null && activePath === loadedPathRef.current && activeId !== loadedIdRef.current;
    loadedIdRef.current = activeId;
    if (activePath === loadedPathRef.current && !isReload) return;
    if (isSameTab) {
      // Only the file was renamed, so the text, the caret and the view are already right.
      loadedPathRef.current = activePath;
      return;
    }

    const last = savePosition();
    textarea.releaseViewport();
    textarea.restoreFolds([]);
    textarea.editBuffer.setText(content);
    loadedPathRef.current = activePath;
    if (activePath === null) return;

    const { carets, scrollOffsets, folds, paintLoaded } = latest.current;
    textarea.restoreFolds(folds[activePath] ?? []);
    // The props do not have the position yet that was just saved.
    const caret = isReload ? last?.caret : carets[activePath];
    // After a switch to another branch, the text can be shorter than before.
    if (caret) textarea.setCursor(Math.min(caret.row, textarea.lineCount - 1), caret.col);
    const scroll = isReload ? last?.scroll : scrollOffsets[activePath];
    if (scroll) textarea.restoreScroll(scroll.x, scroll.y);
    paintLoaded(activePath, content);
  }, [activeId, activePath, content, latest, loadedPathRef, savePosition, textareaRef]);

  useEffect(() => () => void savePosition(), [savePosition]);
}
