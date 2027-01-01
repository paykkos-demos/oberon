import { useState } from "react";
import { handPointer } from "./mouse-pointer";
import { palette } from "./theme";

interface CheckboxProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** A box to tick. Its label can be clicked too. */
export function Checkbox({ label, checked, onChange }: CheckboxProps) {
  const [hovered, setHovered] = useState(false);

  return (
    <box
      ref={handPointer}
      flexDirection="row"
      flexShrink={0}
      // Only as wide as the label, so that a click next to it does nothing.
      alignSelf="flex-start"
      gap={1}
      paddingX={1}
      backgroundColor={hovered ? palette.surfaceHover : palette.panel}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      onMouseUp={() => onChange(!checked)}
    >
      <text fg={palette.highlight} flexShrink={0} selectable={false}>
        {checked ? "[x]" : "[ ]"}
      </text>
      <text fg={hovered ? palette.text : palette.textDim} wrapMode="word" flexShrink={1} selectable={false}>
        {label}
      </text>
    </box>
  );
}
