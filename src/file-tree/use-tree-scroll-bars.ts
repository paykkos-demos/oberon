import { useRef, useState, type RefObject } from "react";
import { parseColor, type MouseEvent, type OptimizedBuffer, type ScrollBoxRenderable } from "@opentui/core";
import { NO_HOVER, partColor, type ScrollBarHover, type ScrollBarPart } from "../shared/scroll-bar";
import { palette } from "../shared/theme";
import { paintHoveredArrow, paintSlimTrack, partAt } from "./tree-scroll-bars";

export function useTreeScrollBars(scrollRef: RefObject<ScrollBoxRenderable | null>, focused: boolean, surface: string) {
  const [hover, setHover] = useState<ScrollBarHover>(NO_HOVER);
  const draggingRef = useRef<"x" | "y" | null>(null);

  const onMouse = (event: MouseEvent) => {
    const box = scrollRef.current;
    if (!box) return;
    const parts = { x: partAt(box.horizontalScrollBar, event), y: partAt(box.verticalScrollBar, event) };

    if (event.type === "down") {
      const axis = parts.y !== null ? "y" : "x";
      const isOnTrack = parts[axis] === "thumb" || parts[axis] === "track";
      draggingRef.current = event.button === 0 && isOnTrack ? axis : null;
    }
    if (event.type === "up") draggingRef.current = null;

    const hoveredPart = (axis: "x" | "y"): ScrollBarPart | null => {
      const part = parts[axis];
      if (draggingRef.current !== null) return draggingRef.current === axis ? "thumb" : null;
      return event.type === "out" || part === "track" ? null : part;
    };
    const next = { x: hoveredPart("x"), y: hoveredPart("y") };
    setHover((current) => (current.x === next.x && current.y === next.y ? current : next));
  };

  const paint = (buffer: OptimizedBuffer) => {
    const box = scrollRef.current;
    if (!box) return;
    const { horizontalScrollBar, verticalScrollBar } = box;
    const background = parseColor(surface);
    if (horizontalScrollBar.visible) {
      paintSlimTrack(horizontalScrollBar, buffer, partColor("thumb", hover.x, focused), palette.muted, background);
    }
    paintHoveredArrow(horizontalScrollBar, buffer, hover.x, focused, background);
    paintHoveredArrow(verticalScrollBar, buffer, hover.y, focused, background);
  };

  const optionsFor = (hovered: ScrollBarPart | null) => ({
    showArrows: true,
    arrowOptions: { foregroundColor: partColor("start", null, focused) },
    trackOptions: { backgroundColor: palette.muted, foregroundColor: partColor("thumb", hovered, focused) },
  });

  return { onMouse, paint, vertical: optionsFor(hover.y), horizontal: optionsFor(hover.x) };
}
