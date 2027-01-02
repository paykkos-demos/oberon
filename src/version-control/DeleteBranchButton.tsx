import { useRef, useState } from "react";
import type { BoxRenderable } from "@opentui/core";
import { handPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";
import { useTooltip } from "../shared/use-tooltip";

export const DELETE_WIDTH = 3;

interface DeleteBranchButtonProps {
  /** Whether its row is selected. */
  selected: boolean;
  onPress: () => void;
  /** The list draws the tooltip, because its scrolling part would cut it off. Gets the button's row on the screen, or null to hide it. */
  onTooltip: (screenY: number | null) => void;
}

export function DeleteBranchButton({ selected, onPress, onTooltip }: DeleteBranchButtonProps) {
  const [hovered, setHovered] = useState(false);
  const boxRef = useRef<BoxRenderable | null>(null);
  const tooltip = useTooltip(() => onTooltip(boxRef.current?.screenY ?? null));
  const leave = () => {
    tooltip.hide();
    onTooltip(null);
  };

  return (
    <box
      ref={(box: BoxRenderable | null) => {
        boxRef.current = box;
        handPointer(box);
      }}
      width={DELETE_WIDTH}
      height={1}
      flexShrink={0}
      paddingX={1}
      backgroundColor={hovered ? palette.surfaceHover : undefined}
      onMouseOver={() => {
        setHovered(true);
        tooltip.wait();
      }}
      onMouseOut={() => {
        setHovered(false);
        leave();
      }}
      // On release, or else the question that opens would get the release.
      onMouseUp={(event) => {
        event.stopPropagation();
        leave();
        if (event.button === 0) onPress();
      }}
    >
      <text fg={hovered ? palette.gitDeleted : selected ? palette.markedText : palette.muted} wrapMode="none" selectable={false}>
        ×
      </text>
    </box>
  );
}
