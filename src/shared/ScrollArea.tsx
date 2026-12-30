import { useLayoutEffect, type ReactNode, type RefObject } from "react";
import type { ScrollBarRenderable } from "@opentui/core";
import "./scroll-bar-element";
import { useBarOptions } from "./use-bar-options";

/** The empty cells at both ends of every scrollbar. */
const BAR_MARGIN = 1;

interface ScrollAreaProps {
  verticalBarRef: RefObject<ScrollBarRenderable | null>;
  horizontalBarRef: RefObject<ScrollBarRenderable | null>;
  focused: boolean;
  surface: string;
  onSelect: () => void;
  onScrollVertical: (position: number) => void;
  onScrollHorizontal: (position: number) => void;
  children: ReactNode;
}

/** Scrolling content with a bar on its right and one below it. The owner tells the bars their sizes with `syncBar`. */
export function ScrollArea({
  verticalBarRef,
  horizontalBarRef,
  focused,
  surface,
  onSelect,
  onScrollVertical,
  onScrollHorizontal,
  children,
}: ScrollAreaProps) {
  const options = useBarOptions({ verticalBarRef, horizontalBarRef, focused, surface, onSelect });

  // A new bar is visible until it gets its first size. Without this, both would flash up.
  useLayoutEffect(() => {
    verticalBarRef.current?.resetVisibilityControl();
    horizontalBarRef.current?.resetVisibilityControl();
  }, [verticalBarRef, horizontalBarRef]);

  return (
    <box flexDirection="row" flexGrow={1} minHeight={0}>
      <box flexDirection="column" flexGrow={1} flexShrink={1} flexBasis={0} minHeight={0}>
        <box flexDirection="row" flexGrow={1} minHeight={0}>
          {children}
        </box>
        <scroll-bar
          ref={horizontalBarRef}
          orientation="horizontal"
          showArrows
          height={1}
          marginX={BAR_MARGIN}
          flexShrink={0}
          onChange={onScrollHorizontal}
          {...options.horizontal}
        />
      </box>
      <scroll-bar
        ref={verticalBarRef}
        orientation="vertical"
        showArrows
        width={1}
        marginY={BAR_MARGIN}
        flexShrink={0}
        onChange={onScrollVertical}
        {...options.vertical}
      />
    </box>
  );
}
