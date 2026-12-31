import { useState } from "react";
import { arrowPointer, handPointer } from "./mouse-pointer";
import { palette } from "./theme";

export interface ButtonProps {
  label: string;
  onActivate: () => void;
  focused?: boolean;
  disabled?: boolean;
}

export function Button({ label, onActivate, focused = false, disabled = false }: ButtonProps) {
  const [isPointedAt, setPointedAt] = useState(false);
  const hovered = isPointedAt && !disabled;

  const borderColor = focused ? palette.highlight : palette.borderDim;
  const backgroundColor = hovered
    ? palette.surfaceHover
    : focused
      ? palette.surfaceFocus
      : palette.panel;
  const fg = disabled ? palette.muted : focused || hovered ? palette.text : palette.textDim;

  return (
    <box
      ref={disabled ? arrowPointer : handPointer}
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
      onMouseOver={() => setPointedAt(true)}
      onMouseOut={() => setPointedAt(false)}
      onMouseUp={disabled ? undefined : onActivate}
    >
      <text fg={fg} textAlign="center">
        {label}
      </text>
    </box>
  );
}
