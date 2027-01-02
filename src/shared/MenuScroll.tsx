import { useRef, type ReactNode } from "react";
import type { ScrollBoxRenderable } from "@opentui/core";
import { useAnimationTick } from "@opentui/react";
import { CoveredContext } from "./overlay-store";
import { ScrollArea } from "./ScrollArea";
import { palette } from "./theme";
import { NO_BARS, useScrollBoxBars } from "./use-scroll-box-bars";
import { useVisibleRows } from "./use-visible-rows";

export const SCROLLBAR_WIDTH = 1;
const SCROLL_FPS = 30;

const ignoreSelect = () => {};

interface MenuScrollProps<Item> {
  /** A new array scrolls to the highlighted entry again. */
  items: readonly Item[];
  highlightedIndex: number;
  /** Draws an entry, which must be one row high. */
  children: (item: Item, index: number) => ReactNode;
}

/** The entries of a long menu. It scrolls to the highlighted one when that changes. */
export function MenuScroll<Item>({ items, highlightedIndex, children }: MenuScrollProps<Item>) {
  const scrollRef = useRef<ScrollBoxRenderable | null>(null);
  const bars = useScrollBoxBars(scrollRef);
  const { start, end } = useVisibleRows(scrollRef, items.length);

  // Not in an effect: a list that just opened has no size yet and would stay at its top.
  const shownRef = useRef<{ items: readonly Item[]; index: number } | null>(null);
  useAnimationTick(SCROLL_FPS, () => {
    const box = scrollRef.current;
    const isShown = shownRef.current?.items === items && shownRef.current.index === highlightedIndex;
    if (!box || isShown || box.scrollHeight < items.length) return;
    shownRef.current = { items, index: highlightedIndex };
    box.scrollTop = Math.min(highlightedIndex, Math.max(box.scrollTop, highlightedIndex + 1 - box.viewport.height));
  });

  return (
    // The menu is above the dimmed app, and so are the arrows of its bar.
    <CoveredContext value={false}>
      <ScrollArea {...bars} focused surface={palette.panel} onSelect={ignoreSelect}>
        <box flexGrow={1} flexShrink={1} flexBasis={0} minHeight={0} paddingX={1}>
          <scrollbox ref={scrollRef} scrollY flexGrow={1} scrollbarOptions={NO_BARS}>
            <box height={start} flexShrink={0} />
            {items.slice(start, end).map((item, index) => children(item, start + index))}
            <box height={items.length - end} flexShrink={0} />
          </scrollbox>
        </box>
      </ScrollArea>
    </CoveredContext>
  );
}
