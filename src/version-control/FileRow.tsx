import { TextAttributes, type MouseEvent } from "@opentui/core";
import { iconSourceForFile } from "../icons";
import { useRepaintToken } from "../shared/repaint-store";
import { palette } from "../shared/theme";
import type { ChangeKind, FileChange } from "./parse-status";

const INDENT = 2;

const LOOKS: Record<ChangeKind, { letter: string; color: string }> = {
  modified: { letter: "M", color: palette.gitModified },
  added: { letter: "A", color: palette.gitAdded },
  deleted: { letter: "D", color: palette.gitDeleted },
  renamed: { letter: "R", color: palette.gitAdded },
  copied: { letter: "C", color: palette.gitAdded },
  untracked: { letter: "U", color: palette.gitAdded },
  conflict: { letter: "!", color: palette.gitDeleted },
};

interface FileRowProps {
  change: FileChange;
  background: string;
  selected: boolean;
  cursor: boolean;
  onClick: (event: MouseEvent) => void;
}

export function FileRow({ change, background, selected, cursor, onClick }: FileRowProps) {
  useRepaintToken();
  const { letter, color } = LOOKS[change.kind];
  const surface = selected ? palette.surfaceHover : background;

  return (
    <box
      flexDirection="row"
      gap={1}
      height={1}
      flexShrink={0}
      paddingLeft={INDENT}
      backgroundColor={surface}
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
    </box>
  );
}
