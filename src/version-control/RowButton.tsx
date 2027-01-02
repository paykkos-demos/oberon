import { useEffect, useState } from "react";
import type { BoxRenderable, KeyEvent } from "@opentui/core";
import { BUTTON_ICON_WIDTH, ButtonIcon, type ButtonIconName } from "../icons/ButtonIcon";
import { useModalStop } from "../shared/modal-focus";
import { iconColor } from "../shared/icon-color";
import { handPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";
import { useTooltip } from "../shared/use-tooltip";
import type { RowTooltip } from "./row-tooltip";

/** Without the empty cell before it. */
export const rowButtonWidth = (label: string) => 1 + BUTTON_ICON_WIDTH + Bun.stringWidth(label) + 1;

interface RowButtonProps {
  /** Unique in the modal. */
  name: string;
  icon: ButtonIconName;
  /** Behind the icon. */
  label: string;
  color: string;
  /** That of the row. */
  background: string;
  tooltip: string;
  tooltipToLeft?: boolean;
  width: number;
  /** Only the buttons of the selected row are reached with the keyboard. */
  selected: boolean;
  onPress: () => void;
  onTooltip: (tooltip: RowTooltip | null) => void;
  /** For the keys of the list, such as Up and Down. */
  onKey: (key: KeyEvent) => boolean;
}

/** A button inside the row of a branch. */
export function RowButton({ name, icon, label, color: ownColor, background: rowBackground, tooltip: text, tooltipToLeft, width, selected, onPress, onTooltip, onKey }: RowButtonProps) {
  const [hovered, setHovered] = useState(false);
  const { ref, focused } = useModalStop(name, { disabled: !selected, press: onPress, onKey });
  const tooltip = useTooltip(() => onTooltip(ref.current && { text, button: ref.current, toLeft: tooltipToLeft }));
  const color = iconColor(hovered || focused, selected ? palette.markedText : ownColor);
  const background = hovered ? palette.surfaceHover : focused ? palette.surfaceFocus : rowBackground;
  const hideTooltip = () => {
    tooltip.hide();
    onTooltip(null);
  };
  // The button can go away under the pointer, such as after a push.
  useEffect(() => () => onTooltip(null), [onTooltip]);

  return (
    <box
      ref={(box: BoxRenderable | null) => {
        ref.current = box;
        handPointer(box);
      }}
      flexDirection="row"
      width={width}
      height={1}
      marginLeft={1}
      paddingX={1}
      flexShrink={0}
      backgroundColor={background}
      onMouseOver={() => {
        setHovered(true);
        tooltip.wait();
      }}
      onMouseOut={() => {
        setHovered(false);
        hideTooltip();
      }}
      // On release, or else a modal that opens would get the release.
      onMouseUp={(event) => {
        event.stopPropagation();
        hideTooltip();
        if (event.button === 0) onPress();
      }}
    >
      <ButtonIcon name={icon} color={color} background={background} isHot={hovered || focused} />
      <text fg={color} wrapMode="none" selectable={false}>
        {label}
      </text>
    </box>
  );
}
