import { useState } from "react";
import { TextAttributes } from "@opentui/core";
import { keepSelection } from "../shared/Backdrop";
import { handPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";

const PADDING = 2;

export const menuButtonWidth = (label: string) => label.length + 2 * PADDING;

interface MenuBarButtonProps {
  label: string;
  open: boolean;
  onClick: () => void;
}

/** The name of a menu in the menu bar. While a menu is open, its backdrop takes the clicks and closes it. */
export function MenuBarButton({ label, open, onClick }: MenuBarButtonProps) {
  const [hovered, setHovered] = useState(false);

  return (
    <box
      ref={handPointer}
      paddingX={PADDING}
      flexShrink={0}
      backgroundColor={open ? palette.surfaceFocus : hovered ? palette.surfaceHover : palette.panel}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      onMouseDown={keepSelection}
      onMouseUp={onClick}
    >
      <text
        fg={open || hovered ? palette.text : palette.textDim}
        attributes={open ? TextAttributes.BOLD : undefined}
        selectable={false}
      >
        {label}
      </text>
    </box>
  );
}
