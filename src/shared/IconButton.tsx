import { useState } from "react";
import { TextAttributes } from "@opentui/core";
import { handPointer } from "./mouse-pointer";
import { palette } from "./theme";
import { Tooltip } from "./Tooltip";
import { useTooltip } from "./use-tooltip";

interface IconButtonProps {
  /** One to three characters that work as an icon. */
  icon: string;
  isUnderlined?: boolean;
  /** Shown as a tooltip. */
  label: string;
  /** For a button at the right side, where the tooltip would not fit otherwise. */
  hasTooltipToLeft?: boolean;
  active: boolean;
  onPress: () => void;
}

export function IconButton({ icon, isUnderlined = false, label, hasTooltipToLeft = false, active, onPress }: IconButtonProps) {
  const [hovered, setHovered] = useState(false);
  const tooltip = useTooltip();
  const background = active ? palette.marked : hovered ? palette.surfaceHover : undefined;

  return (
    <box
      ref={handPointer}
      flexShrink={0}
      height={1}
      paddingX={1}
      backgroundColor={background}
      onMouseOver={() => {
        setHovered(true);
        tooltip.wait();
      }}
      onMouseOut={() => {
        setHovered(false);
        tooltip.hide();
      }}
      // Not on release: a text selection dragged out of the editor can end here.
      onMouseDown={(event) => {
        tooltip.hide();
        if (event.button === 0) onPress();
      }}
    >
      <text
        fg={active ? palette.markedText : hovered ? palette.text : palette.textDim}
        attributes={isUnderlined ? TextAttributes.UNDERLINE : 0}
        wrapMode="none"
        selectable={false}
      >
        {icon}
      </text>
      {tooltip.visible && <Tooltip text={label} top={1} {...(hasTooltipToLeft ? { right: 0 } : { left: 0 })} />}
    </box>
  );
}
