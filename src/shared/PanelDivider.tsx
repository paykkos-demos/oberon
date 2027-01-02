import { useRef, useState } from "react";
import type { MouseEvent } from "@opentui/core";
import { useTerminalDimensions } from "@opentui/react";
import { sidewaysResizePointer, upDownResizePointer } from "./mouse-pointer";
import { palette } from "./theme";

/** The border of both panels. */
const SIZE = 2;
/** See-through, so that the borders stay visible. */
const HOVER_TINT = `${palette.text}33`;

interface PanelDividerProps {
  /** A vertical one is between a left and a right panel, a horizontal one between an upper and a lower. */
  orientation: "vertical" | "horizontal";
  /** Called during a drag, with the first column of the right panel, or the first row of the lower one. */
  onDrag: (position: number) => void;
}

/** Lies over the borders where two panels meet, and takes no space itself. Dragging it changes the size of the panels. */
export function PanelDivider({ orientation, onDrag }: PanelDividerProps) {
  const isVertical = orientation === "vertical";
  const [hovered, setHovered] = useState(false);
  const [isDragging, setDragging] = useState(false);
  const window = useTerminalDimensions();
  /** How far the pointer is from the start of the second panel, or null without a drag. */
  const grabRef = useRef<number | null>(null);

  const handleMouse = (event: MouseEvent) => {
    const position = isVertical ? event.x : event.y;
    // Something else that is dragged across the borders, such as a scrollbar, has a source.
    if (event.type === "over" && !event.source) setHovered(true);
    // The pointer leaves the borders for a moment on every step of a drag.
    if (event.type === "out" && grabRef.current === null) setHovered(false);
    if (event.type === "down" && event.button === 0) {
      const box = event.currentTarget;
      if (box) grabRef.current = position - (isVertical ? box.screenX : box.screenY) - SIZE / 2;
      setHovered(true);
      // Keeps the text selection in the editor.
      event.preventDefault();
    }
    // Selecting text across the borders also sends drag events.
    if (event.type === "drag" && grabRef.current !== null) {
      setDragging(true);
      onDrag(position - grabRef.current);
    }
    if (event.type === "up") {
      grabRef.current = null;
      setDragging(false);
    }
  };

  return (
    <box width={isVertical ? 0 : "100%"} height={isVertical ? "100%" : 0} flexShrink={0} zIndex={2}>
      {/* OpenTUI also sends the end of a drag to what is below the pointer, which would focus a panel. This takes it instead. */}
      {isDragging && (
        <box position="absolute" left={-window.width} top={-window.height} width={2 * window.width} height={2 * window.height} />
      )}
      <box
        ref={isVertical ? sidewaysResizePointer : upDownResizePointer}
        position="absolute"
        left={isVertical ? -SIZE / 2 : 0}
        top={isVertical ? 0 : -SIZE / 2}
        width={isVertical ? SIZE : "100%"}
        height={isVertical ? "100%" : SIZE}
        backgroundColor={hovered ? HOVER_TINT : undefined}
        onMouse={handleMouse}
      />
    </box>
  );
}
