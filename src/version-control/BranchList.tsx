import { useMemo, useRef, useState } from "react";
import type { KeyEvent, ScrollBoxRenderable } from "@opentui/core";
import { useModalStop } from "../shared/modal-focus";
import { rowStep } from "../shared/scroll-rows";
import { ScrollArea } from "../shared/ScrollArea";
import { palette } from "../shared/theme";
import { Tooltip } from "../shared/Tooltip";
import { NO_BARS, useScrollBoxBars } from "../shared/use-scroll-box-bars";
import { useVisibleRows } from "../shared/use-visible-rows";
import { branchColumns, BranchRow, rowWidth } from "./BranchRow";
import type { Branch } from "./read-branches";
import { tooltipPlace, type RowTooltip } from "./row-tooltip";

interface BranchListProps {
  /** Unique in the modal. */
  name: string;
  startsFocused?: boolean;
  label: string;
  branches: readonly Branch[];
  /** Shown when there are no branches. */
  emptyText: string;
  selected: string | null;
  onSelect: (ref: string) => void;
  onDelete: (branch: Branch) => void;
  /** The `ref` of each branch that has something to push. */
  pushable: ReadonlySet<string>;
  onPush: (branch: Branch) => void;
  onPull: () => void;
}

/** A box with branches, which scrolls in both directions. Its size does not depend on them. */
export function BranchList(props: BranchListProps) {
  const { name, startsFocused, label, branches, emptyText, selected, onSelect, onDelete, pushable, onPush, onPull } = props;
  const scrollRef = useRef<ScrollBoxRenderable | null>(null);
  const bars = useScrollBoxBars(scrollRef);
  const { start, end } = useVisibleRows(scrollRef, branches.length);
  const index = branches.findIndex(({ ref }) => ref === selected);

  const moveTo = (row: number) => {
    onSelect(branches[row].ref);
    const box = scrollRef.current;
    if (box) box.scrollTop = Math.max(row - box.viewport.height + 1, Math.min(row, box.scrollTop));
  };
  const handleKey = (key: KeyEvent): boolean => {
    const branch = branches[index];
    if (key.name === "delete" || key.name === "backspace") {
      if (branch && !branch.isCurrent && !key.repeated) onDelete(branch);
      return true;
    }
    const step = rowStep(key, scrollRef.current?.viewport.height ?? 1);
    if (step === null || branches.length === 0) return false;
    // Without a selected row in this list, the first step goes to its start or end.
    const row = index < 0 ? (step > 0 ? step - 1 : branches.length + step) : index + step;
    moveTo(Math.max(0, Math.min(branches.length - 1, row)));
    return true;
  };
  const { ref: boxRef, focused, focus } = useModalStop(name, { startsFocused, onKey: handleKey });
  /** Up and Down in a button of a row go back to the rows. */
  const handleButtonKey = (key: KeyEvent): boolean => {
    if (!handleKey(key)) return false;
    focus();
    return true;
  };
  const [tooltip, setTooltip] = useState<RowTooltip | null>(null);
  const columns = useMemo(() => branchColumns(branches, pushable), [branches, pushable]);

  return (
    <box
      ref={boxRef}
      border
      borderStyle="rounded"
      borderColor={focused ? palette.highlight : palette.borderDim}
      title={` ${label} `}
      titleColor={focused ? palette.text : palette.textDim}
      flexGrow={1}
      flexShrink={1}
      flexBasis={0}
      minWidth={0}
      // The tooltip reaches over the other list.
      zIndex={tooltip === null ? 0 : 1}
      minHeight={0}
    >
      {branches.length === 0 ? (
        <box flexGrow={1} alignItems="center" justifyContent="center">
          <text fg={palette.muted} selectable={false}>
            {emptyText}
          </text>
        </box>
      ) : (
        <ScrollArea {...bars} focused surface={palette.panel} onSelect={focus}>
          <scrollbox
            ref={scrollRef}
            scrollX
            scrollY
            flexGrow={1}
            flexShrink={1}
            flexBasis={0}
            minHeight={0}
            focusable={false}
            scrollbarOptions={NO_BARS}
          >
            {/* As wide as all rows, which may not be mounted. */}
            <box height={start} minWidth={rowWidth(columns)} flexShrink={0} />
            {branches.slice(start, end).map((branch) => (
              <BranchRow
                key={branch.ref}
                branch={branch}
                columns={columns}
                selected={branch.ref === selected}
                onSelect={() => {
                  focus();
                  onSelect(branch.ref);
                }}
                onPull={onPull}
                onDelete={() => onDelete(branch)}
                canPush={pushable.has(branch.ref)}
                onPush={() => onPush(branch)}
                onTooltip={setTooltip}
                onButtonKey={handleButtonKey}
              />
            ))}
            <box height={branches.length - end} flexShrink={0} />
          </scrollbox>
        </ScrollArea>
      )}
      {tooltip !== null && boxRef.current && <Tooltip {...tooltipPlace(tooltip, boxRef.current)} />}
    </box>
  );
}
