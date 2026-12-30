import { useState } from "react";
import { iconSourceForFile } from "../icons";
import { handPointer } from "../shared/mouse-pointer";
import { useRepaintToken } from "../shared/repaint-store";
import { palette } from "../shared/theme";
import type { FileMatches } from "./search-files";

interface ResultFileRowProps {
  file: FileMatches;
  background: string;
  open: boolean;
  onToggle: () => void;
}

export function ResultFileRow({ file, background, open, onToggle }: ResultFileRowProps) {
  const [hovered, setHovered] = useState(false);
  useRepaintToken();
  const surface = hovered ? palette.surfaceHover : background;

  return (
    <box
      ref={handPointer}
      flexDirection="row"
      gap={1}
      height={1}
      flexShrink={0}
      backgroundColor={surface}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      // Not on release: a text selection dragged out of the editor can end here.
      onMouseDown={(event) => {
        if (event.button === 0) onToggle();
      }}
    >
      <text fg={palette.text} flexShrink={0} selectable={false}>
        {open ? "▾" : "▸"}
      </text>
      <image
        source={iconSourceForFile(file.name, 32, surface)}
        protocol="auto"
        fit="fit"
        width={2}
        height={1}
        flexShrink={0}
      />
      <text fg={palette.text} wrapMode="none" truncate minWidth={0} flexShrink={1} selectable={false}>
        {file.name}
      </text>
      {/* Gives up its space long before the name does. */}
      <text fg={palette.muted} wrapMode="none" truncate minWidth={0} flexGrow={1} flexShrink={1000} selectable={false}>
        {file.folder}
      </text>
      <text fg={hovered ? palette.text : palette.textDim} flexShrink={0} selectable={false}>
        {String(file.matches.length)}
      </text>
    </box>
  );
}
