import { useEffect, useRef, useState } from "react";
import type { BoxRenderable } from "@opentui/core";
import { BUTTON_ICON_WIDTH, ButtonIcon } from "../icons/ButtonIcon";
import { handPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";
import { useTooltip } from "../shared/use-tooltip";
import { targetsOf, type ChangeAction } from "./change-actions";
import type { ChangeGroupId } from "./change-groups-store";
import type { FileChange } from "./parse-status";
import type { RowTooltip } from "./row-tooltip";

const TOOLTIPS: Record<ChangeAction, { file: string; group: string }> = {
  add: { file: "Add to Staged", group: "Add all to Staged" },
  unstage: { file: "Take out of Staged", group: "Take all out of Staged" },
  revert: { file: "Revert this file", group: "Revert all changes" },
};

export interface ChangeButtonsProps {
  onAction: (action: ChangeAction, changes: readonly FileChange[]) => void;
  onTooltip: (tooltip: RowTooltip | null) => void;
}

interface RowButtonsProps extends ChangeButtonsProps {
  group: ChangeGroupId;
  changes: readonly FileChange[];
  isWholeGroup?: boolean;
  /** That of the row. */
  background?: string;
}

/** The buttons at the end of a row. One that is not possible leaves its place empty, so that they are in line in all rows. */
export function ChangeButtons({ group, changes, isWholeGroup = false, background, onAction, onTooltip }: RowButtonsProps) {
  const actions: ChangeAction[] = ["revert", group === "staged" ? "unstage" : "add"];
  return actions.map((action) => {
    const targets = targetsOf(action, group, changes, isWholeGroup);
    if (targets.length === 0) return <box key={action} width={BUTTON_ICON_WIDTH} flexShrink={0} />;
    return (
      <ChangeButton
        key={action}
        icon={action}
        tooltip={TOOLTIPS[action][isWholeGroup ? "group" : "file"]}
        background={background}
        onPress={() => onAction(action, targets)}
        onTooltip={onTooltip}
      />
    );
  });
}

interface ChangeButtonProps {
  icon: ChangeAction;
  tooltip: string;
  background?: string;
  onPress: () => void;
  onTooltip: (tooltip: RowTooltip | null) => void;
}

function ChangeButton({ icon, tooltip: text, background, onPress, onTooltip }: ChangeButtonProps) {
  const [hovered, setHovered] = useState(false);
  const boxRef = useRef<BoxRenderable | null>(null);
  const isPressedRef = useRef(false);
  const tooltip = useTooltip(() => onTooltip(boxRef.current && { text, button: boxRef.current, toLeft: true }));
  const leave = () => {
    tooltip.hide();
    onTooltip(null);
  };
  // The row goes away under the pointer, once its file is in the other group.
  useEffect(() => () => onTooltip(null), [onTooltip]);

  return (
    <box
      ref={(box: BoxRenderable | null) => {
        boxRef.current = box;
        handPointer(box);
      }}
      width={BUTTON_ICON_WIDTH}
      height={1}
      flexShrink={0}
      onMouseOver={() => {
        setHovered(true);
        tooltip.wait();
      }}
      onMouseOut={() => {
        setHovered(false);
        isPressedRef.current = false;
        leave();
      }}
      onMouseDown={() => {
        isPressedRef.current = true;
      }}
      // On release, or else a modal that opens would get the release. Only after a press, because a text selection can end here.
      onMouseUp={(event) => {
        event.stopPropagation();
        leave();
        if (event.button === 0 && isPressedRef.current) onPress();
        isPressedRef.current = false;
      }}
    >
      <ButtonIcon name={icon} color={palette.textDim} background={background} isHot={hovered} />
    </box>
  );
}
