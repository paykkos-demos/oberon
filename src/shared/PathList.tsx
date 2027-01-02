import { useRef } from "react";
import type { ScrollBoxRenderable } from "@opentui/core";
import { useModalScroll } from "./modal-focus";
import { ScrollArea } from "./ScrollArea";
import { scrollRows } from "./scroll-rows";
import { palette } from "./theme";
import { NO_BARS, useScrollBoxBars } from "./use-scroll-box-bars";
import { useVisibleRows } from "./use-visible-rows";

const DEFAULT_MAX_ROWS = 12;
/** With a horizontal bar, one row and that bar. */
const MIN_HEIGHT = 2;

const ignoreSelect = () => {};

/** A flat list of paths, or other lines of text, in a modal. It scrolls in both directions. It only takes the height it needs. */
export function PathList({ rows, width, maxRows = DEFAULT_MAX_ROWS }: { rows: readonly string[]; width: number; maxRows?: number }) {
  const scrollRef = useRef<ScrollBoxRenderable | null>(null);
  const bars = useScrollBoxBars(scrollRef);
  useModalScroll((key) => scrollRef.current !== null && scrollRows(scrollRef.current, key));
  const { start, end } = useVisibleRows(scrollRef, rows.length);

  return (
    <box height={Math.min(rows.length, maxRows) + 1} minHeight={MIN_HEIGHT} flexShrink={1}>
      <ScrollArea {...bars} focused surface={palette.panel} onSelect={ignoreSelect}>
        <scrollbox
          ref={scrollRef}
          scrollX
          scrollY
          flexGrow={1}
          flexShrink={1}
          flexBasis={0}
          minHeight={0}
          focusable={false}
          scrollbarOptions={NO_BARS}
        >
          {/* As wide as the longest row, which may not be mounted. */}
          <box height={start} minWidth={width} flexShrink={0} />
          {rows.slice(start, end).map((row, index) => (
            <text key={start + index} fg={palette.text} height={1} minWidth={width} flexShrink={0} wrapMode="none" selectable={false}>
              {row}
            </text>
          ))}
          <box height={rows.length - end} flexShrink={0} />
        </scrollbox>
      </ScrollArea>
    </box>
  );
}
