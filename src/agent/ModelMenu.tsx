import { useRef } from "react";
import type { ScrollBoxRenderable } from "@opentui/core";
import { useAnimationTick, useTerminalDimensions } from "@opentui/react";
import { menuWidth } from "../menus/menu-width";
import { MenuRow } from "../menus/MenuRow";
import { useOverlay } from "../shared/overlay-store";
import { ScrollArea } from "../shared/ScrollArea";
import { palette } from "../shared/theme";
import { NO_BARS, useScrollBoxBars } from "../shared/use-scroll-box-bars";
import { useVisibleRows } from "../shared/use-visible-rows";
import { useAgentStore } from "./agent-store";
import { useModelMenuStore } from "./model-menu-store";

const MAX_ROWS = 12;
const BORDER = 2;
const SCROLLBAR_WIDTH = 1;
const SCROLL_FPS = 30;

const ignoreSelect = () => {};

function OpenModelMenu() {
  const { anchor, highlightedIndex, closeMenu, setHighlight, activate } = useModelMenuStore();
  const items = useAgentStore((state) => state.models).map(({ key, name, provider }) => ({
    id: key,
    label: name,
    keys: provider,
  }));
  const terminal = useTerminalDimensions();
  const overlayRef = useOverlay();
  const scrollRef = useRef<ScrollBoxRenderable | null>(null);
  const bars = useScrollBoxBars(scrollRef);
  const { start, end } = useVisibleRows(scrollRef, items.length);

  const height = Math.min(items.length, MAX_ROWS, Math.max(1, terminal.height - 1 - BORDER)) + BORDER;
  const width = Math.min(terminal.width, Math.max(anchor.width, menuWidth(items) + SCROLLBAR_WIDTH));

  // Not in an effect: a list that just opened has no size yet and would stay at its top.
  const shownIndexRef = useRef(-1);
  useAnimationTick(SCROLL_FPS, () => {
    const box = scrollRef.current;
    if (!box || shownIndexRef.current === highlightedIndex || box.scrollHeight < items.length) return;
    shownIndexRef.current = highlightedIndex;
    box.scrollTop = Math.min(highlightedIndex, Math.max(box.scrollTop, highlightedIndex + 1 - box.viewport.height));
  });

  return (
    <>
      <box position="absolute" top={0} left={0} width="100%" height="100%" zIndex={999} onMouseUp={closeMenu} />
      <box
        ref={overlayRef}
        position="absolute"
        // The main view starts one row below the top of the window, so this is the row below the field.
        top={Math.max(0, Math.min(anchor.y, terminal.height - 1 - height))}
        left={Math.max(0, Math.min(anchor.x, terminal.width - width))}
        width={width}
        height={height}
        zIndex={1000}
        border
        borderStyle="rounded"
        borderColor={palette.highlight}
        backgroundColor={palette.panel}
        onMouseUp={(event) => event.stopPropagation()}
      >
        <ScrollArea {...bars} focused surface={palette.panel} onSelect={ignoreSelect}>
          <box flexGrow={1} flexShrink={1} flexBasis={0} minHeight={0} paddingX={1}>
            <scrollbox ref={scrollRef} scrollY flexGrow={1} scrollbarOptions={NO_BARS}>
              <box height={start} flexShrink={0} />
              {items.slice(start, end).map((item, index) => (
                <MenuRow
                  key={item.id}
                  item={item}
                  highlighted={start + index === highlightedIndex}
                  onHighlight={() => setHighlight(start + index)}
                  onActivate={() => {
                    setHighlight(start + index);
                    activate();
                  }}
                />
              ))}
              <box height={items.length - end} flexShrink={0} />
            </scrollbox>
          </box>
        </ScrollArea>
      </box>
    </>
  );
}

/** The list of models below the field. It is part of the main view, so that it reaches over all panels. */
export function ModelMenu() {
  return useModelMenuStore((state) => state.open) ? <OpenModelMenu /> : null;
}
