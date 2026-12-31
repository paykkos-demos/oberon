import { useRef, useState } from "react";
import type { MouseEvent } from "@opentui/core";
import { DIVIDER_SIZE } from "./layout";
import { sidewaysResizePointer, upDownResizePointer } from "./mouse-pointer";
import { palette } from "./theme";

interface PanelDividerProps {
  /** A vertical bar is between a left and a right panel, a horizontal one between an upper and a lower. */
  orientation: "vertical" | "horizontal";
  /** Called while the bar is dragged, with the pointer's column for a vertical bar, or its row for a horizontal one. */
  onDrag: (position: number) => void;
}

export function PanelDivider({ orientation, onDrag }: PanelDividerProps) {
  const isVertical = orientation === "vertical";
  const [hovered, setHovered] = useState(false);
  const draggingRef = useRef(false);

  const handleMouse = (event: MouseEvent) => {
    // Something else that is dragged across the bar, such as a scrollbar, has a source.
    if (event.type === "over" && !event.source) setHovered(true);
    // The pointer leaves the bar for a moment on every step of a drag.
    if (event.type === "out" && !draggingRef.current) setHovered(false);
    if (event.type === "down" && event.button === 0) {
      draggingRef.current = true;
      setHovered(true);
      // Keeps the text selection in the editor.
      event.preventDefault();
    }
    // Selecting text across the bar also sends it drag events.
    if (event.type === "drag" && draggingRef.current) onDrag(isVertical ? event.x : event.y);
    if (event.type === "up") draggingRef.current = false;
  };

  return (
    <box
      ref={isVertical ? sidewaysResizePointer : upDownResizePointer}
      width={isVertical ? DIVIDER_SIZE : "100%"}
      height={isVertical ? "100%" : DIVIDER_SIZE}
      flexShrink={0}
      justifyContent="center"
      alignItems="center"
      backgroundColor={hovered ? palette.surfaceHover : palette.background}
      onMouse={handleMouse}
    >
      <text fg={palette.text} selectable={false}>
        {hovered ? (isVertical ? "↔" : "↕") : " "}
      </text>
    </box>
  );
}
