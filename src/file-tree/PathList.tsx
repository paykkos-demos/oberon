import { useRef } from "react";
import type { ScrollBoxRenderable } from "@opentui/core";
import { ScrollArea } from "../shared/ScrollArea";
import { palette } from "../shared/theme";
import { NO_BARS, useScrollBoxBars } from "../shared/use-scroll-box-bars";
import { useVisibleRows } from "../shared/use-visible-rows";

const MAX_ROWS = 12;
/** With a horizontal bar, one row and that bar. */
const MIN_HEIGHT = 2;

const ignoreSelect = () => {};

/** A flat list of paths that scrolls in both directions. It only takes the height it needs. */
export function PathList({ rows, width }: { rows: readonly string[]; width: number }) {
  const scrollRef = useRef<ScrollBoxRenderable | null>(null);
  const bars = useScrollBoxBars(scrollRef);
  const { start, end } = useVisibleRows(scrollRef, rows.length);

  return (
    <box height={Math.min(rows.length, MAX_ROWS) + 1} minHeight={MIN_HEIGHT} flexShrink={1}>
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
