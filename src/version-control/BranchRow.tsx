import { useState } from "react";
import type { KeyEvent } from "@opentui/core";
import { handPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";
import { DELETE_WIDTH, DeleteBranchButton } from "./DeleteBranchButton";
import { ageText, SIGN_COLOR, syncCounts } from "./branch-text";
import { canPull } from "./pull-branch";
import type { Branch } from "./read-branches";
import type { RowTooltip } from "./row-tooltip";
import { signsWidth, SyncSign } from "./SyncSign";

export interface BranchColumns {
  name: number;
  /** Zero without any sign. */
  push: number;
  pull: number;
  age: number;
}

const GAP = 2;
const PADDING = 1;
const GONE = "!";

const widest = (texts: string[]) => Math.max(0, ...texts.map((text) => Bun.stringWidth(text)));
const isGone = ({ isRemote, state }: Branch) => !isRemote && state === "gone";
/** A branch that can be pulled always has the sign, because only a fetch finds out what is new. */
const pullCount = (branch: Branch) => syncCounts(branch).pull ?? (canPull(branch) ? "" : null);

/** The width of each column, so that they are in line in all rows. */
export const branchColumns = (branches: readonly Branch[]): BranchColumns => ({
  name: widest(branches.map(({ name }) => name)),
  push: signsWidth(branches.map((branch) => (isGone(branch) ? "" : syncCounts(branch).push))),
  pull: signsWidth(branches.map(pullCount)),
  age: widest(branches.map(({ lastCommit }) => ageText(lastCommit))),
});

/** With the empty cell before each sign. */
export const rowWidth = ({ name, push, pull, age }: BranchColumns) =>
  DELETE_WIDTH + name + (push > 0 ? 1 + push : 0) + (pull > 0 ? 1 + pull : 0) + GAP + age + PADDING;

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
  const sign = { background, selected, onTooltip, onKey: onButtonKey };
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
      <text
        fg={colorOf(hovered ? palette.text : isCurrent ? palette.muted : palette.textDim)}
        minWidth={columns.name}
        flexGrow={1}
        flexShrink={0}
        wrapMode="none"
        selectable={false}
      >
        {branch.name}
      </text>
      {isGone(branch) ? (
        <text fg={colorOf(SIGN_COLOR)} marginLeft={1} paddingLeft={2} width={columns.push} flexShrink={0} wrapMode="none" selectable={false}>
          {GONE}
        </text>
      ) : (
        <SyncSign
          {...sign}
          name={`push ${branch.ref}`}
          icon="push"
          count={syncCounts(branch).push}
          width={columns.push}
          tooltip="Push this branch"
          onPress={canPush ? onPush : undefined}
        />
      )}
      <SyncSign
        {...sign}
        name="pull"
        icon="pull"
        count={pullCount(branch)}
        width={columns.pull}
        tooltip={`Pull from ${branch.upstream}`}
        onPress={canPull(branch) ? onPull : undefined}
      />
      <text fg={colorOf(hovered ? palette.text : palette.muted)} marginLeft={GAP} flexShrink={0} wrapMode="none" selectable={false}>
        {ageText(branch.lastCommit).padStart(columns.age)}
      </text>
    </box>
  );
}
