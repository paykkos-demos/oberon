import { useRef, useState } from "react";
import type { MouseEvent } from "@opentui/core";
import { DIVIDER_WIDTH } from "../shared/layout";
import { resizePointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";

interface PanelDividerProps {
  /** Called with the pointer's column while the bar is dragged. */
  onDrag: (x: number) => void;
}

export function PanelDivider({ onDrag }: PanelDividerProps) {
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
    if (event.type === "drag" && draggingRef.current) onDrag(event.x);
    if (event.type === "up") draggingRef.current = false;
  };

  return (
    <box
      ref={resizePointer}
      width={DIVIDER_WIDTH}
      height="100%"
      flexShrink={0}
      justifyContent="center"
      backgroundColor={hovered ? palette.surfaceHover : palette.background}
      onMouse={handleMouse}
    >
      <text fg={palette.text} selectable={false}>
        {hovered ? "↔" : " "}
      </text>
    </box>
  );
}
