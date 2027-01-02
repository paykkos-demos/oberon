import { useLayoutEffect, type ReactNode, type RefObject } from "react";
import type { ScrollBarRenderable } from "@opentui/core";
import { BarArrows } from "./BarArrows";
import { setPointer } from "./mouse-pointer";
import { partAt } from "./scroll-bar-element";
import { SurfaceContext } from "./surface-context";
import { useBarOptions } from "./use-bar-options";
import { useLatest } from "./use-latest";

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

  // OpenTUI's bars keep the first function they get, and ignore a new one.
  const latest = useLatest({ onScrollVertical, onScrollHorizontal });

  // A new bar is visible until it gets its first size. Without this, both would flash up.
  useLayoutEffect(() => {
    verticalBarRef.current?.resetVisibilityControl();
    horizontalBarRef.current?.resetVisibilityControl();
    for (const bar of [verticalBarRef.current, horizontalBarRef.current]) {
      if (bar) setPointer(bar, (event) => (partAt(bar, event) ? "pointer" : "default"));
    }
  }, [verticalBarRef, horizontalBarRef]);

  // Before each layout, so that the vertical bar always ends with the content, above the horizontal bar.
  useLayoutEffect(() => {
    const vertical = verticalBarRef.current;
    if (!vertical) return;
    let isShortened = false;
    vertical.onLifecyclePass = () => {
      const isVisible = horizontalBarRef.current?.visible ?? false;
      // Only on a change: every write asks for another frame, so the renderer would never rest.
      if (isVisible === isShortened) return;
      isShortened = isVisible;
      vertical.marginBottom = isShortened ? 1 : 0;
    };
  }, [verticalBarRef, horizontalBarRef]);

  return (
    <box flexDirection="row" flexGrow={1} minHeight={0}>
      <box flexDirection="column" flexGrow={1} flexShrink={1} flexBasis={0} minHeight={0}>
        <box flexDirection="row" flexGrow={1} minHeight={0}>
          <SurfaceContext value={surface}>{children}</SurfaceContext>
        </box>
        <scroll-bar
          ref={horizontalBarRef}
          orientation="horizontal"
          showArrows
          height={1}
          flexShrink={0}
          onChange={(position: number) => latest.current.onScrollHorizontal(position)}
          {...options.horizontal}
        />
      </box>
      <scroll-bar
        ref={verticalBarRef}
        orientation="vertical"
        showArrows
        width={1}
        flexShrink={0}
        onChange={(position: number) => latest.current.onScrollVertical(position)}
        {...options.vertical}
      />
      <BarArrows barRef={verticalBarRef} hovered={options.hover.y} focused={focused} surface={surface} />
      <BarArrows barRef={horizontalBarRef} hovered={options.hover.x} focused={focused} surface={surface} />
    </box>
  );
}
