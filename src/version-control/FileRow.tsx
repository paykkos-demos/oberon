import { useState } from "react";
import { TextAttributes, type MouseEvent } from "@opentui/core";
import { iconSourceForFile } from "../icons";
import { useRepaintToken } from "../shared/repaint-store";
import { palette } from "../shared/theme";
import { CHANGE_LOOKS } from "./change-looks";
import { ChangeButtons, type ChangeButtonsProps } from "./ChangeButtons";
import type { ChangeGroupId } from "./change-groups-store";
import type { FileChange } from "./parse-status";

const INDENT = 2;

interface FileRowProps extends ChangeButtonsProps {
  group: ChangeGroupId;
  change: FileChange;
  background: string;
  selected: boolean;
  cursor: boolean;
  onClick: (event: MouseEvent) => void;
}

export function FileRow({ group, change, background, selected, cursor, onClick, ...buttons }: FileRowProps) {
  useRepaintToken();
  const [hovered, setHovered] = useState(false);
  const { letter, color } = CHANGE_LOOKS[change.kind];
  const surface = selected ? palette.surfaceSelected : hovered ? palette.surfaceHover : background;

  return (
    <box
      flexDirection="row"
      gap={1}
      height={1}
      flexShrink={0}
      paddingLeft={INDENT}
      backgroundColor={surface}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      onMouseUp={(event) => {
        if (event.button === 0) onClick(event);
      }}
    >
      <image
        source={iconSourceForFile(change.name, 32, surface)}
        protocol="auto"
        fit="fit"
        width={2}
        height={1}
        flexShrink={0}
      />
      <text
        fg={cursor ? palette.accent : color}
        wrapMode="none"
        truncate
        minWidth={0}
        flexShrink={1}
        selectable={false}
        attributes={change.kind === "deleted" ? TextAttributes.STRIKETHROUGH : 0}
      >
        {change.name}
      </text>
      {/* Gives up its space long before the name does. */}
      <text fg={palette.muted} wrapMode="none" truncate minWidth={0} flexGrow={1} flexShrink={1000} selectable={false}>
        {change.folder}
      </text>
      <text fg={color} flexShrink={0} selectable={false}>
        {letter}
      </text>
      <ChangeButtons {...buttons} group={group} changes={[change]} background={surface} />
    </box>
  );
}
