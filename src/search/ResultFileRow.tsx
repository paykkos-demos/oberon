import { useState } from "react";
import { iconSourceForFile } from "../icons";
import { ButtonIcon } from "../icons/ButtonIcon";
import { iconColor } from "../shared/icon-color";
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
      <ButtonIcon name={open ? "open" : "closed"} color={palette.text} background={surface} isHot={hovered} />
      <image
        source={iconSourceForFile(file.name, 32, surface)}
        protocol="auto"
        fit="fit"
        width={2}
        height={1}
        flexShrink={0}
      />
      <text fg={iconColor(hovered, palette.text)} wrapMode="none" truncate minWidth={0} flexShrink={1} selectable={false}>
        {file.name}
      </text>
      {/* Gives up its space long before the name does. */}
      <text fg={palette.muted} wrapMode="none" truncate minWidth={0} flexGrow={1} flexShrink={1000} selectable={false}>
        {file.folder}
      </text>
      <text fg={iconColor(hovered, palette.textDim)} flexShrink={0} selectable={false}>
        {String(file.matches.length)}
      </text>
    </box>
  );
}
