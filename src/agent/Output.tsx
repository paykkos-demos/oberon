import { useRef } from "react";
import type { ScrollBoxRenderable } from "@opentui/core";
import { ScrollArea } from "../shared/ScrollArea";
import { palette } from "../shared/theme";
import { NO_BARS, useScrollBoxBars } from "../shared/use-scroll-box-bars";
import { AGENT_OUTPUT_ID } from "./element-ids";
import type { OutputItem } from "./output-items";
import { OutputEntry } from "./OutputEntry";
import { useAnswerScroll } from "./use-answer-scroll";

interface OutputProps {
  items: OutputItem[];
  /** Whether the agent works on something that is not shown yet. */
  isWaiting: boolean;
  isFinished: boolean;
  /** Whether the output is on screen, and not the code editor. */
  isShown: boolean;
  focused: boolean;
  onSelect: () => void;
}

/** The conversation. It follows new text at its end, unless the user has scrolled up, then shows the beginning of the answer. */
export function Output({ items, isWaiting, isFinished, isShown, focused, onSelect }: OutputProps) {
  const scrollRef = useRef<ScrollBoxRenderable | null>(null);
  const bars = useScrollBoxBars(scrollRef);
  useAnswerScroll({ scrollRef, items, isFinished, isShown });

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
          id={AGENT_OUTPUT_ID}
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
