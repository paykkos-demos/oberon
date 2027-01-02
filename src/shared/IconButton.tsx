import { useState } from "react";
import { TextAttributes } from "@opentui/core";
import { ButtonIcon, type ButtonIconName } from "../icons/ButtonIcon";
import { iconColor } from "./icon-color";
import { handPointer } from "./mouse-pointer";
import { palette } from "./theme";
import { Tooltip } from "./Tooltip";
import { useTooltip } from "./use-tooltip";

interface IconButtonProps {
  /** One to three characters that work as an icon. */
  icon?: string;
  /** A drawn icon instead, which is larger than a character. */
  picture?: ButtonIconName;
  isUnderlined?: boolean;
  /** Shown as a tooltip. */
  label: string;
  /** For a button at the right side, where the tooltip would not fit otherwise. */
  hasTooltipToLeft?: boolean;
  active: boolean;
  /** Whether the keyboard is at the button. */
  focused?: boolean;
  onPress: () => void;
}

export function IconButton({ icon, picture, isUnderlined = false, label, hasTooltipToLeft = false, active, focused = false, onPress }: IconButtonProps) {
  const [hovered, setHovered] = useState(false);
  const tooltip = useTooltip();
  const background = active ? palette.marked : hovered ? palette.surfaceHover : focused ? palette.surfaceFocus : undefined;
  const color = active ? palette.markedText : iconColor(hovered || focused, palette.textDim);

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
      {picture && <ButtonIcon name={picture} color={color} background={background} isHot={hovered || focused} />}
      {icon !== undefined && (
        <text fg={color} attributes={isUnderlined ? TextAttributes.UNDERLINE : 0} wrapMode="none" selectable={false}>
          {icon}
        </text>
      )}
      {tooltip.visible && <Tooltip text={label} top={1} {...(hasTooltipToLeft ? { right: 0 } : { left: 0 })} />}
    </box>
  );
}
