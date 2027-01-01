import { useState } from "react";
import type { MouseEvent } from "@opentui/core";
import { handPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";

interface FoldButtonProps {
  isFolded: boolean;
  focused: boolean;
  onToggle: () => void;
}

/** The mark beside the line number of a block. A folded one stands out. */
export function FoldButton({ isFolded, focused, onToggle }: FoldButtonProps) {
  const [hovered, setHovered] = useState(false);
  const foldedColor = focused ? palette.text : palette.textDim;
  const openColor = focused ? palette.muted : palette.borderDim;
  const color = isFolded ? foldedColor : openColor;

  return (
    <text
      ref={handPointer}
      width={1}
      height={1}
      selectable={false}
      fg={hovered ? palette.text : color}
      bg={hovered ? palette.surfaceHover : undefined}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      onMouseDown={(event: MouseEvent) => {
        if (event.button === 0) onToggle();
      }}
    >
      {isFolded ? "▸" : "▾"}
    </text>
  );
}
