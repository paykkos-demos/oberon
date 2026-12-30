import { useCallback, useRef, useState, type RefObject } from "react";
import type { ScrollBarRenderable } from "@opentui/core";
import { useAnimationTick } from "@opentui/react";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import { syncBar } from "../shared/scroll-bar-element";

const SCROLL_POLL_FPS = 30;

export interface VisibleLines {
  first: number;
  height: number;
  total: number;
}

export function useViewportSync(
  textareaRef: RefObject<IndependentScrollEditor | null>,
  verticalBarRef: RefObject<ScrollBarRenderable | null>,
  horizontalBarRef: RefObject<ScrollBarRenderable | null>,
) {
  const [visibleLines, setVisibleLines] = useState<VisibleLines>({ first: 0, height: 0, total: 0 });
  const syncingRef = useRef(false);

  useAnimationTick(SCROLL_POLL_FPS, () => {
    const view = textareaRef.current?.editorView;
    if (!view) return;
    const { offsetX, offsetY, width, height } = view.getViewport();
    const total = view.getTotalVirtualLineCount();
    syncingRef.current = true;
    try {
      syncBar(verticalBarRef.current, total, height, offsetY);
      syncBar(horizontalBarRef.current, view.getLogicalLineInfo().lineWidthColsMax, width, offsetX);
    } finally {
      syncingRef.current = false;
    }
    setVisibleLines({ first: offsetY, height, total });
  });

  const scrollVertical = useCallback((position: number) => {
    if (!syncingRef.current) textareaRef.current?.scrollAxisTo("y", position);
  }, [textareaRef]);
  const scrollHorizontal = useCallback((position: number) => {
    if (!syncingRef.current) textareaRef.current?.scrollAxisTo("x", position);
  }, [textareaRef]);

  return { visibleLines, scrollVertical, scrollHorizontal };
}
