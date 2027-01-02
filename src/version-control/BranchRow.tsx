import { useState } from "react";
import type { KeyEvent } from "@opentui/core";
import { handPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";
import { DELETE_WIDTH, DeleteBranchButton } from "./DeleteBranchButton";
import { ageText, pushCount, SIGN_COLOR, stateSign } from "./branch-text";
import { canPull } from "./pull-branch";
import type { Branch } from "./read-branches";
import type { RowTooltip } from "./row-tooltip";
import { RowButton, rowButtonWidth } from "./RowButton";

export interface BranchColumns {
  /** With the button behind the current one. */
  name: number;
  /** The sign, or the button for pushing. */
  sign: number;
  age: number;
}

const GAP = 2;
const PADDING = 1;
const PULL_LABEL = " pull";
const PULL_WIDTH = rowButtonWidth(PULL_LABEL);

const largest = (widths: number[]) => Math.max(0, ...widths);
const widest = (texts: string[]) => largest(texts.map((text) => Bun.stringWidth(text)));
/** The empty cells of the button are part of the gaps beside the column, so that the signs are in line. */
const pushWidth = (branch: Branch) => rowButtonWidth(pushCount(branch)) - 2;

/** The width of each column, so that they are in line in all rows. */
export const branchColumns = (branches: readonly Branch[], pushable: ReadonlySet<string>): BranchColumns => ({
  name: largest(branches.map((branch) => Bun.stringWidth(branch.name) + (canPull(branch) ? 1 + PULL_WIDTH : 0))),
  sign: largest(branches.map((branch) => (pushable.has(branch.ref) ? pushWidth(branch) : Bun.stringWidth(stateSign(branch))))),
  age: widest(branches.map(({ lastCommit }) => ageText(lastCommit))),
});

export const rowWidth = ({ name, sign, age }: BranchColumns) =>
  DELETE_WIDTH + name + (sign > 0 ? GAP + sign : 0) + GAP + age + PADDING;

interface BranchRowProps {
  branch: Branch;
  columns: BranchColumns;
  selected: boolean;
  onSelect: () => void;
  onDelete: () => void;
  canPush: boolean;
  onPush: () => void;
  onPull: () => void;
  onTooltip: (tooltip: RowTooltip | null) => void;
  /** Keys while a button of the row has the focus. */
  onButtonKey: (key: KeyEvent) => boolean;
}

/**
 * The name of a branch is never shortened. The button for deleting is before it, so that a long name does not push it out of view.
 * The current branch is gray, because it can neither be switched to nor deleted. It can still be selected, to reach its buttons.
 */
export function BranchRow(props: BranchRowProps) {
  const { branch, columns, selected, onSelect, onDelete, canPush, onPush, onPull, onTooltip, onButtonKey } = props;
  const [hovered, setHovered] = useState(false);
  const { isCurrent } = branch;
  const background = selected ? palette.marked : hovered ? palette.surfaceHover : palette.panel;
  const button = { background, selected, onTooltip, onKey: onButtonKey };
  const colorOf = (color: string) => (selected ? palette.markedText : color);

  return (
    <box
      ref={handPointer}
      flexDirection="row"
      height={1}
      minWidth={rowWidth(columns)}
      flexShrink={0}
      paddingRight={PADDING}
      backgroundColor={background}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      onMouseUp={(event) => {
        if (event.button === 0) onSelect();
      }}
    >
      {isCurrent ? (
        <text fg={colorOf(palette.gitAdded)} width={DELETE_WIDTH} flexShrink={0} wrapMode="none" selectable={false}>
          {" ●"}
        </text>
      ) : (
        <DeleteBranchButton selected={selected} onPress={onDelete} onTooltip={onTooltip} />
      )}
      <box flexDirection="row" minWidth={columns.name} flexGrow={1} flexShrink={0}>
        <text fg={colorOf(hovered ? palette.text : isCurrent ? palette.muted : palette.textDim)} flexShrink={0} wrapMode="none" selectable={false}>
          {branch.name}
        </text>
        {canPull(branch) && (
          <RowButton
            {...button}
            name="pull"
            icon="pull"
            label={PULL_LABEL}
            color={palette.accent}
            tooltip={`Pull from ${branch.upstream}`}
            width={PULL_WIDTH}
            onPress={onPull}
          />
        )}
      </box>
      {canPush ? (
        <RowButton
          {...button}
          name={`push ${branch.ref}`}
          icon="push"
          label={pushCount(branch)}
          color={SIGN_COLOR}
          tooltip="Push this branch"
          tooltipToLeft
          width={columns.sign + 2}
          onPress={onPush}
        />
      ) : (
        columns.sign > 0 && (
          <text fg={colorOf(SIGN_COLOR)} marginLeft={GAP} width={columns.sign} flexShrink={0} wrapMode="none" selectable={false}>
            {stateSign(branch)}
          </text>
        )
      )}
      <text fg={colorOf(hovered ? palette.text : palette.muted)} marginLeft={canPush ? GAP - 1 : GAP} flexShrink={0} wrapMode="none" selectable={false}>
        {ageText(branch.lastCommit).padStart(columns.age)}
      </text>
    </box>
  );
}
