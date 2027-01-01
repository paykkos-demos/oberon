import { useState } from "react";
import { handPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";
import type { FolderEntry } from "./folder-entries";

interface FolderRowProps {
  entry: FolderEntry;
  /** Whether the keyboard is at this row. */
  active: boolean;
  onActivate: () => void;
}

export function FolderRow({ entry, active, onActivate }: FolderRowProps) {
  const [hovered, setHovered] = useState(false);
  // Without a folder there is nothing to select yet.
  const selected = active && entry.folder !== null;
  const highlighted = active || hovered;
  const background = selected ? palette.marked : highlighted ? palette.surfaceHover : palette.background;

  return (
    <box
      ref={handPointer}
      flexDirection="row"
      justifyContent="space-between"
      gap={2}
      height={1}
      flexShrink={0}
      paddingX={1}
      backgroundColor={background}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      onMouseUp={(event) => {
        if (event.button === 0) onActivate();
      }}
    >
      <text
        fg={selected ? palette.markedText : highlighted ? palette.text : palette.textDim}
        wrapMode="none"
        truncate
        minWidth={0}
        flexShrink={1}
        selectable={false}
      >
        {entry.label}
      </text>
      {/* Gives up its space long before the name does. */}
      <text
        fg={selected ? palette.markedText : highlighted ? palette.accent : palette.muted}
        wrapMode="none"
        truncate
        minWidth={0}
        flexShrink={1000}
        selectable={false}
      >
        {entry.detail}
      </text>
    </box>
  );
}
