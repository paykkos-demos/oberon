import { useState } from "react";
import type { MouseEvent } from "@opentui/core";
import { iconSourceForDirectory, iconSourceForFile } from "../icons";
import { ButtonIcon } from "../icons/ButtonIcon";
import { iconColor } from "../shared/icon-color";
import { handPointer } from "../shared/mouse-pointer";
import { isPrimaryClick } from "../shared/primary-modifier";
import { useRepaintToken } from "../shared/repaint-store";
import { palette } from "../shared/theme";
import { CHANGE_LOOKS } from "../version-control/change-looks";
import type { ChangeKind } from "../version-control/parse-status";
import type { TreeEntry } from "./read-directory";
import { GAP, ICON_WIDTH, INDENT, INDICATOR_WIDTH } from "./row-layout";

const ICON_HEIGHT = 1;

interface TreeRowProps {
  entry: TreeEntry;
  change: ChangeKind | undefined;
  background: string;
  selected: boolean;
  cursor: boolean;
  open: boolean;
  onToggle: (path: string) => void;
  onMouseUp: (entry: TreeEntry, event: MouseEvent) => void;
  onSelect: () => void;
}

export function TreeRow({
  entry,
  change,
  background,
  selected,
  cursor,
  open,
  onToggle,
  onMouseUp,
  onSelect,
}: TreeRowProps) {
  useRepaintToken();
  const [hovered, setHovered] = useState(false);
  const [isArrowHovered, setArrowHovered] = useState(false);

  const surface = selected ? palette.surfaceSelected : hovered ? palette.surfaceHover : background;

  const look = change && CHANGE_LOOKS[change];
  /** A folder only has the color. A sign behind its name would look like a second arrow. */
  const letter = entry.isDirectory ? undefined : look?.letter;
  // The background already marks a selected row, such as that of the active tab, so its name can keep the color of git.
  const nameColor =
    cursor && !(look && selected) ? palette.accent : (look?.color ?? (entry.ignored && !hovered ? palette.muted : palette.text));
  const indicatorColor = cursor ? palette.accent : palette.text;

  const source = entry.isDirectory
    ? iconSourceForDirectory(32, surface)
    : iconSourceForFile(entry.path, 32, surface);

  return (
    <box
      id={entry.path}
      flexDirection="row"
      paddingLeft={entry.depth * INDENT}
      gap={GAP}
      backgroundColor={surface}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      onMouseUp={(event) => onMouseUp(entry, event)}
    >
      <box
        ref={entry.isDirectory ? handPointer : undefined}
        width={INDICATOR_WIDTH}
        flexShrink={0}
        onMouseOver={() => setArrowHovered(true)}
        onMouseOut={() => setArrowHovered(false)}
        onMouseUp={(e) => {
          if (!entry.isDirectory || e.button !== 0) return;
          if (e.modifiers.shift || isPrimaryClick(e.modifiers)) return;
          onSelect();
          onToggle(entry.path);
          e.stopPropagation();
        }}
      >
        {entry.isDirectory && (
          <ButtonIcon name={open ? "open" : "closed"} color={indicatorColor} background={surface} isHot={isArrowHovered} />
        )}
      </box>
      <image
        source={source}
        protocol="auto"
        fit="fit"
        width={ICON_WIDTH}
        height={ICON_HEIGHT}
        flexShrink={0}
      />
      <text
        fg={iconColor(isArrowHovered, nameColor)}
        minWidth={Bun.stringWidth(entry.name)}
        flexGrow={letter ? 0 : 1}
        flexShrink={0}
        wrapMode="none"
      >
        {entry.name}
      </text>
      {look && letter && (
        <text fg={look.color} flexShrink={0} selectable={false}>
          {letter}
        </text>
      )}
    </box>
  );
}
