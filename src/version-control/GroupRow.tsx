import { useState } from "react";
import { TextAttributes } from "@opentui/core";
import { ButtonIcon } from "../icons/ButtonIcon";
import { iconColor } from "../shared/icon-color";
import { handPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";
import { ChangeButtons, type ChangeButtonsProps } from "./ChangeButtons";
import type { ChangeGroupId } from "./change-groups-store";
import type { FileChange } from "./parse-status";

interface GroupRowProps extends ChangeButtonsProps {
  group: ChangeGroupId;
  label: string;
  changes: readonly FileChange[];
  open: boolean;
  onToggle: () => void;
}

export function GroupRow({ group, label, changes, open, onToggle, ...buttons }: GroupRowProps) {
  const [hovered, setHovered] = useState(false);
  const [isLabelHovered, setLabelHovered] = useState(false);
  const background = hovered ? palette.surfaceHover : undefined;

  return (
    <box
      flexDirection="row"
      gap={1}
      height={1}
      flexShrink={0}
      backgroundColor={background}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
    >
      {/* Everything but the buttons opens and closes the group. */}
      <box
        ref={handPointer}
        flexDirection="row"
        gap={1}
        flexGrow={1}
        flexShrink={1}
        minWidth={0}
        onMouseOver={() => setLabelHovered(true)}
        onMouseOut={() => setLabelHovered(false)}
        // Not on release: a text selection dragged out of the editor can end here.
        onMouseDown={(event) => {
          if (event.button === 0) onToggle();
        }}
      >
        <ButtonIcon name={open ? "open" : "closed"} color={palette.text} background={background} isHot={isLabelHovered} />
        <text
          fg={iconColor(isLabelHovered, palette.text)}
          flexGrow={1}
          flexShrink={1}
          minWidth={0}
          wrapMode="none"
          truncate
          selectable={false}
          attributes={TextAttributes.BOLD}
        >
          {label}
        </text>
        <text fg={iconColor(isLabelHovered, palette.textDim)} flexShrink={0} selectable={false}>
          {String(changes.length)}
        </text>
      </box>
      <ChangeButtons {...buttons} group={group} changes={changes} isWholeGroup background={background} />
    </box>
  );
}
