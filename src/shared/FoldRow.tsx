import { useState } from "react";
import type { BoxRenderable } from "@opentui/core";
import { ButtonIcon } from "../icons/ButtonIcon";
import { iconColor } from "./icon-color";
import { useModalStop } from "./modal-focus";
import { handPointer } from "./mouse-pointer";
import { palette } from "./theme";

interface FoldRowProps {
  /** Unique in the modal. */
  name: string;
  title: string;
  open: boolean;
  /** Without hover and focus. */
  color: string;
  onToggle: () => void;
}

/** The row in a modal that opens and closes what is below it. */
export function FoldRow({ name, title, open, color: ownColor, onToggle }: FoldRowProps) {
  const [hovered, setHovered] = useState(false);
  const { ref, focused } = useModalStop(name, { press: onToggle });
  const color = iconColor(hovered || focused, ownColor);
  const background = hovered ? palette.surfaceHover : focused ? palette.surfaceFocus : undefined;
  return (
    <box
      ref={(box: BoxRenderable | null) => {
        ref.current = box;
        handPointer(box);
      }}
      flexDirection="row"
      gap={1}
      height={1}
      maxWidth="100%"
      flexShrink={0}
      alignSelf="flex-start"
      backgroundColor={background}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      onMouseDown={(event) => {
        if (event.button === 0) onToggle();
      }}
    >
      <ButtonIcon name={open ? "open" : "closed"} color={color} background={background} isHot={hovered || focused} />
      <text fg={color} flexShrink={1} minWidth={0} wrapMode="none" truncate selectable={false}>
        {title}
      </text>
    </box>
  );
}
