import { useRef } from "react";
import type { ScrollBoxRenderable } from "@opentui/core";
import { ScrollArea } from "../shared/ScrollArea";
import { palette } from "../shared/theme";
import { NO_BARS, useScrollBoxBars } from "../shared/use-scroll-box-bars";
import type { OutputItem } from "./output-items";
import { OutputEntry } from "./OutputEntry";

interface OutputProps {
  items: OutputItem[];
  /** Whether the agent works on something that is not shown yet. */
  isWaiting: boolean;
  focused: boolean;
  onSelect: () => void;
}

/** The conversation. It follows new text at its end, unless the user has scrolled up. */
export function Output({ items, isWaiting, focused, onSelect }: OutputProps) {
  const scrollRef = useRef<ScrollBoxRenderable | null>(null);
  const bars = useScrollBoxBars(scrollRef);

  if (items.length === 0) {
    return (
      <box flexGrow={1} minHeight={0} alignItems="center" justifyContent="center">
        <text fg={palette.muted}>no output yet</text>
      </box>
    );
  }

  return (
    <ScrollArea {...bars} focused={focused} surface={focused ? palette.surfaceFocus : palette.panel} onSelect={onSelect}>
      <box flexGrow={1} flexShrink={1} flexBasis={0} minHeight={0} paddingX={1}>
        <scrollbox
          ref={scrollRef}
          scrollY
          stickyScroll
          stickyStart="bottom"
          flexGrow={1}
          scrollbarOptions={NO_BARS}
          contentOptions={{ flexDirection: "column", gap: 1 }}
        >
          {items.map((item) => (
            <OutputEntry key={item.id} item={item} />
          ))}
          {isWaiting && (
            <text fg={palette.muted} flexShrink={0}>
              Working…
            </text>
          )}
        </scrollbox>
      </box>
    </ScrollArea>
  );
}
