import { useCallback, useRef, type RefObject } from "react";
import type { ScrollBarRenderable, ScrollBoxRenderable } from "@opentui/core";
import { useAnimationTick } from "@opentui/react";
import { syncBar } from "./scroll-bar-element";

const SCROLL_POLL_FPS = 30;

/** For the scroll box: it cannot leave its own bars any space at their ends, so `ScrollArea` draws them. */
export const NO_BARS = { visible: false };

/** Keeps the bars of a `ScrollArea` and a scroll box inside it at the same position. */
export function useScrollBoxBars(scrollRef: RefObject<ScrollBoxRenderable | null>) {
  const verticalBarRef = useRef<ScrollBarRenderable | null>(null);
  const horizontalBarRef = useRef<ScrollBarRenderable | null>(null);
  const syncingRef = useRef(false);

  useAnimationTick(SCROLL_POLL_FPS, () => {
    const box = scrollRef.current;
    const [vertical, horizontal] = [verticalBarRef.current, horizontalBarRef.current];
    if (!box || !vertical || !horizontal || box.viewport.height <= 0) return;
    const { scrollWidth, scrollHeight, viewport } = box;
    // The vertical bar takes a column from the content. The horizontal one lies in the margin and takes nothing.
    const { height } = viewport;
    const width = viewport.width + (vertical.visible ? 1 : 0) - (scrollHeight > height ? 1 : 0);
    syncingRef.current = true;
    try {
      syncBar(vertical, scrollHeight, height, box.scrollTop);
      syncBar(horizontal, scrollWidth, width, box.scrollLeft);
    } finally {
      syncingRef.current = false;
    }
  });

  const onScrollVertical = useCallback((position: number) => {
    if (!syncingRef.current && scrollRef.current) scrollRef.current.scrollTop = position;
  }, [scrollRef]);
  const onScrollHorizontal = useCallback((position: number) => {
    if (!syncingRef.current && scrollRef.current) scrollRef.current.scrollLeft = position;
  }, [scrollRef]);

  return { verticalBarRef, horizontalBarRef, onScrollVertical, onScrollHorizontal };
}
