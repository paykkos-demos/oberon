import { useState } from "react";
import { TextAttributes } from "@opentui/core";
import { handPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";
import { Tooltip } from "../shared/Tooltip";
import { useTooltip } from "../shared/use-tooltip";

interface IconButtonProps {
  /** One to three characters that work as an icon. */
  icon: string;
  isUnderlined?: boolean;
  /** Shown as a tooltip. */
  label: string;
  active: boolean;
  onPress: () => void;
}

export function IconButton({ icon, isUnderlined = false, label, active, onPress }: IconButtonProps) {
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
        fg={active || hovered ? palette.text : palette.textDim}
        attributes={isUnderlined ? TextAttributes.UNDERLINE : 0}
        wrapMode="none"
        selectable={false}
      >
        {icon}
      </text>
      {tooltip.visible && <Tooltip text={label} top={1} left={0} />}
    </box>
  );
}
