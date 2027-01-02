import { useState } from "react";
import type { MouseEvent } from "@opentui/core";
import { ButtonIcon } from "../icons/ButtonIcon";
import { handPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";

interface FoldButtonProps {
  isFolded: boolean;
  focused: boolean;
  surface: string;
  onToggle: () => void;
}

/** The mark beside the line number of a block. A folded one stands out. */
export function FoldButton({ isFolded, focused, surface, onToggle }: FoldButtonProps) {
  const [hovered, setHovered] = useState(false);
  const foldedColor = focused ? palette.text : palette.textDim;
  const openColor = focused ? palette.muted : palette.borderDim;
  const color = isFolded ? foldedColor : openColor;
  const background = hovered ? palette.surfaceHover : surface;

  return (
    <box
      ref={handPointer}
      height={1}
      backgroundColor={background}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      onMouseDown={(event: MouseEvent) => {
        if (event.button === 0) onToggle();
      }}
    >
      <ButtonIcon name={isFolded ? "closed" : "open"} color={color} background={background} isHot={hovered} />
    </box>
  );
}
