import { useLayoutEffect, type ReactNode, type RefObject } from "react";
import type { ScrollBarRenderable } from "@opentui/core";
import { CONTENT_MARGIN } from "./layout";
import { setPointer } from "./mouse-pointer";
import { partAt } from "./scroll-bar-element";
import { useBarOptions } from "./use-bar-options";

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

/**
 * Scrolling content with a bar on its right and one below it. The owner tells the bars their sizes with `syncBar`.
 * The bar below lies in the bottom margin of the panel, so a panel that scrolls sideways needs `CONTENT_MARGIN` there.
 */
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
    for (const bar of [verticalBarRef.current, horizontalBarRef.current]) {
      if (bar) setPointer(bar, (event) => (partAt(bar, event) ? "pointer" : "default"));
    }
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
          // Moves it into the margin, so that it takes no row from the content or the vertical bar.
          marginBottom={-CONTENT_MARGIN}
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
        flexShrink={0}
        onChange={onScrollVertical}
        {...options.vertical}
      />
    </box>
  );
}
