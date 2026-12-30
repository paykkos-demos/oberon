import type { MouseEvent } from "@opentui/core";
import { iconSourceForDirectory, iconSourceForFile } from "../icons";
import { handPointer } from "../shared/mouse-pointer";
import { isPrimaryClick } from "../shared/primary-modifier";
import { useRepaintToken } from "../shared/repaint-store";
import { palette } from "../shared/theme";
import type { TreeEntry } from "./read-directory";
import { GAP, ICON_WIDTH, INDENT, INDICATOR_WIDTH } from "./row-layout";

const ICON_HEIGHT = 1;

interface TreeRowProps {
  entry: TreeEntry;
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
  background,
  selected,
  cursor,
  open,
  onToggle,
  onMouseUp,
  onSelect,
}: TreeRowProps) {
  useRepaintToken();

  const surface = selected ? palette.surfaceHover : background;

  const nameColor = cursor
    ? palette.accent
    : entry.ignored
      ? palette.muted
      : palette.text;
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
      onMouseUp={(event) => onMouseUp(entry, event)}
    >
      <text
        ref={entry.isDirectory ? handPointer : undefined}
        fg={indicatorColor}
        width={INDICATOR_WIDTH}
        flexShrink={0}
        onMouseUp={(e) => {
          if (!entry.isDirectory || e.button !== 0) return;
          if (e.modifiers.shift || isPrimaryClick(e.modifiers)) return;
          onSelect();
          onToggle(entry.path);
          e.stopPropagation();
        }}
      >
        {entry.isDirectory ? (open ? "▾" : "▸") : " "}
      </text>
      <image
        source={source}
        protocol="auto"
        fit="fit"
        width={ICON_WIDTH}
        height={ICON_HEIGHT}
        flexShrink={0}
      />
      <text
        fg={nameColor}
        minWidth={Bun.stringWidth(entry.name)}
        flexGrow={1}
        flexShrink={0}
        wrapMode="none"
      >
        {entry.name}
      </text>
    </box>
  );
}
