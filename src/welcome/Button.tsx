import { useState } from "react";
import { handPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";

export interface ButtonProps {
  label: string;
  onActivate: () => void;
  focused?: boolean;
}

export function Button({ label, onActivate, focused = false }: ButtonProps) {
  const [hovered, setHovered] = useState(false);

  const borderColor = focused ? palette.highlight : palette.borderDim;
  const backgroundColor = hovered
    ? palette.surfaceHover
    : focused
      ? palette.surfaceFocus
      : palette.panel;
  const fg = focused || hovered ? palette.text : palette.textDim;

  return (
    <box
      ref={handPointer}
      border
      borderStyle="rounded"
      borderColor={borderColor}
      backgroundColor={backgroundColor}
      paddingX={3}
      paddingY={0}
      minHeight={3}
      flexShrink={0}
      justifyContent="center"
      alignItems="center"
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      onMouseUp={onActivate}
    >
      <text fg={fg} textAlign="center">
        {label}
      </text>
    </box>
  );
}
