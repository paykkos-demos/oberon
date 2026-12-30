import type { MouseEvent } from "@opentui/core";
import { iconSourceForDirectory, iconSourceForFile } from "../icons";
import { useRepaintToken } from "../shared/repaint-store";
import { palette } from "../shared/theme";
import type { TreeEntry } from "./read-directory";
import type { ClickModifiers } from "./use-row-clicks";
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
  onRowClick: (path: string, modifiers: ClickModifiers) => void;
  onRowContextMenu: (path: string, x: number, y: number) => void;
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
  onRowClick,
  onRowContextMenu,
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
        fg={indicatorColor}
        width={INDICATOR_WIDTH}
        flexShrink={0}
        onMouseUp={(e) => {
          if (!entry.isDirectory) return;
          if (e.button === 2) {
            onRowContextMenu(entry.path, e.x, e.y);
          } else {
            onSelect();
            onRowClick(entry.path, {
              shift: e.modifiers.shift,
              ctrl: e.modifiers.ctrl,
            });
            onToggle(entry.path);
          }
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
