import { useState } from "react";
import { TextAttributes } from "@opentui/core";
import { ButtonIcon } from "../icons/ButtonIcon";
import { iconColor } from "../shared/icon-color";
import { handPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";

interface GroupRowProps {
  label: string;
  count: number;
  open: boolean;
  onToggle: () => void;
}

export function GroupRow({ label, count, open, onToggle }: GroupRowProps) {
  const [hovered, setHovered] = useState(false);

  return (
    <box
      ref={handPointer}
      flexDirection="row"
      gap={1}
      height={1}
      flexShrink={0}
      backgroundColor={hovered ? palette.surfaceHover : undefined}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      // Not on release: a text selection dragged out of the editor can end here.
      onMouseDown={(event) => {
        if (event.button === 0) onToggle();
      }}
    >
      <ButtonIcon name={open ? "open" : "closed"} color={palette.text} background={hovered ? palette.surfaceHover : undefined} isHot={hovered} />
      <text fg={iconColor(hovered, palette.text)} flexGrow={1} wrapMode="none" selectable={false} attributes={TextAttributes.BOLD}>
        {label}
      </text>
      <text fg={iconColor(hovered, palette.textDim)} flexShrink={0} selectable={false}>
        {String(count)}
      </text>
    </box>
  );
}
