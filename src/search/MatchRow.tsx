import { useState } from "react";
import { handPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";
import type { SearchMatch } from "./find-matches";

const INDENT = 2;

interface MatchRowProps {
  match: SearchMatch;
  /** Whether it is the result that was opened last. */
  opened: boolean;
  onPress: () => void;
}

export function MatchRow({ match, opened, onPress }: MatchRowProps) {
  const [hovered, setHovered] = useState(false);
  const color = opened ? palette.accent : hovered ? palette.text : palette.textDim;

  return (
    <box
      ref={handPointer}
      height={1}
      flexShrink={0}
      paddingLeft={INDENT}
      backgroundColor={hovered ? palette.surfaceHover : undefined}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      // Not on release: a text selection dragged out of the editor can end here.
      onMouseDown={(event) => {
        if (event.button === 0) onPress();
      }}
    >
      <text fg={color} wrapMode="none" selectable={false}>
        {match.before}
        <span fg={palette.markedText} bg={palette.marked}>
          {match.text}
        </span>
        {match.after}
      </text>
    </box>
  );
}
