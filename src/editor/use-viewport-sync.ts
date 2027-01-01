import { useCallback, useRef, useState, type RefObject } from "react";
import type { ScrollBarRenderable } from "@opentui/core";
import { useAnimationTick } from "@opentui/react";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import { syncBar } from "../shared/scroll-bar-element";

const SCROLL_POLL_FPS = 30;

export interface VisibleLines {
  /** The line in each row. Those after the end of the text count on. */
  rows: number[];
  total: number;
}

export function useViewportSync(
  textareaRef: RefObject<IndependentScrollEditor | null>,
  verticalBarRef: RefObject<ScrollBarRenderable | null>,
  horizontalBarRef: RefObject<ScrollBarRenderable | null>,
) {
  const [visibleLines, setVisibleLines] = useState<VisibleLines>({ rows: [], total: 0 });
  const syncingRef = useRef(false);

  useAnimationTick(SCROLL_POLL_FPS, () => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const view = textarea.editorView;
    const { offsetX, offsetY, width, height } = view.getViewport();
    const rowCount = view.getTotalVirtualLineCount();
    syncingRef.current = true;
    try {
      syncBar(verticalBarRef.current, rowCount, height, offsetY);
      syncBar(horizontalBarRef.current, textarea.contentWidth(), width, offsetX);
    } finally {
      syncingRef.current = false;
    }
    setVisibleLines({
      rows: Array.from({ length: height }, (_, row) => textarea.lineAt(offsetY + row)),
      total: textarea.lineCount,
    });
  });

  const scrollVertical = useCallback((position: number) => {
    if (!syncingRef.current) textareaRef.current?.scrollAxisTo("y", position);
  }, [textareaRef]);
  const scrollHorizontal = useCallback((position: number) => {
    if (!syncingRef.current) textareaRef.current?.scrollAxisTo("x", position);
  }, [textareaRef]);

  return { visibleLines, scrollVertical, scrollHorizontal };
}
