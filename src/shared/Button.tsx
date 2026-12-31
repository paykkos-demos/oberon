import { useState } from "react";
import { arrowPointer, handPointer } from "./mouse-pointer";
import { palette } from "./theme";

export interface ButtonProps {
  label: string;
  onActivate: () => void;
  /** Shows the orange frame. */
  focused?: boolean;
  disabled?: boolean;
  /** The background behind the button, if it is not that of a panel. */
  surface?: string;
}

export function Button({ label, onActivate, focused = false, disabled = false, surface = palette.panel }: ButtonProps) {
  const [isPointedAt, setPointedAt] = useState(false);
  const hovered = isPointedAt && !disabled;

  const borderColor = focused && !disabled ? palette.highlight : palette.borderDim;
  const backgroundColor = hovered
    ? palette.surfaceHover
    : focused
      ? palette.surfaceFocus
      : surface;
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
