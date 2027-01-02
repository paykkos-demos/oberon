import { useState } from "react";
import { handPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";
import { DELETE_WIDTH, DeleteBranchButton } from "./DeleteBranchButton";
import { ageText, SIGN_COLOR, stateSign } from "./branch-text";
import type { Branch } from "./read-branches";

export interface BranchColumns {
  name: number;
  sign: number;
  age: number;
}

const GAP = 2;
const PADDING = 1;

const widest = (texts: string[]) => Math.max(0, ...texts.map((text) => Bun.stringWidth(text)));

/** The width of each column, so that they are in line in all rows. */
export const branchColumns = (branches: readonly Branch[]): BranchColumns => ({
  name: widest(branches.map(({ name }) => name)),
  sign: widest(branches.map(stateSign)),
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
  onTooltip: (screenY: number | null) => void;
}

/** The name of a branch is never shortened. The button is before it, so that a long name does not push it out of view. */
export function BranchRow({ branch, columns, selected, onSelect, onDelete, onTooltip }: BranchRowProps) {
  const [hovered, setHovered] = useState(false);
  const background = selected ? palette.marked : hovered ? palette.surfaceHover : undefined;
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
      {/* The current branch cannot be deleted. */}
      {branch.isCurrent ? (
        <text fg={colorOf(palette.gitAdded)} width={DELETE_WIDTH} flexShrink={0} wrapMode="none" selectable={false}>
          {" ●"}
        </text>
      ) : (
        <DeleteBranchButton selected={selected} onPress={onDelete} onTooltip={onTooltip} />
      )}
      <text
        fg={colorOf(branch.isCurrent ? palette.gitAdded : hovered ? palette.text : palette.textDim)}
        minWidth={columns.name}
        flexGrow={1}
        flexShrink={0}
        wrapMode="none"
        selectable={false}
      >
        {branch.name}
      </text>
      {columns.sign > 0 && (
        <text fg={colorOf(SIGN_COLOR)} marginLeft={GAP} width={columns.sign} flexShrink={0} wrapMode="none" selectable={false}>
          {stateSign(branch)}
        </text>
      )}
      <text fg={colorOf(hovered ? palette.text : palette.muted)} marginLeft={GAP} flexShrink={0} wrapMode="none" selectable={false}>
        {ageText(branch.lastCommit).padStart(columns.age)}
      </text>
    </box>
  );
}
