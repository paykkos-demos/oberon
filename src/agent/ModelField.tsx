import { useRef, useState } from "react";
import type { BoxRenderable } from "@opentui/core";
import { ButtonIcon } from "../icons/ButtonIcon";
import { iconColor } from "../shared/icon-color";
import { handPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";
import type { ModelMenuAnchor } from "./model-menu-store";

interface ModelFieldProps {
  /** The name of the chosen model. */
  value: string;
  open: boolean;
  onOpen: (anchor: ModelMenuAnchor) => void;
}

/** A dropdown with a label above it. Like the search fields, it has no frame. */
export function ModelField({ value, open, onOpen }: ModelFieldProps) {
  const [hovered, setHovered] = useState(false);
  const boxRef = useRef<BoxRenderable | null>(null);
  const color = iconColor(hovered, open ? palette.text : palette.textDim);
  const background = hovered && !open ? palette.surfaceHover : palette.field;

  return (
    <box flexDirection="column" flexShrink={0}>
      <text fg={palette.textDim} wrapMode="none" selectable={false}>
        Model
      </text>
      <box
        ref={(box: BoxRenderable | null) => {
          boxRef.current = box;
          handPointer(box);
        }}
        flexDirection="row"
        gap={1}
        height={1}
        paddingX={1}
        backgroundColor={background}
        onMouseOver={() => setHovered(true)}
        onMouseOut={() => setHovered(false)}
        // On release: the menu closes on a release outside, so it must not open before this one.
        onMouseUp={(event) => {
          const box = boxRef.current;
          if (box && event.button === 0) onOpen({ x: box.screenX, y: box.screenY, width: box.width });
        }}
      >
        <text fg={color} flexGrow={1} flexShrink={1} flexBasis={0} minWidth={0} wrapMode="none" truncate selectable={false}>
          {value}
        </text>
        <ButtonIcon name="open" color={color} background={background} isHot={hovered} />
      </box>
    </box>
  );
}
