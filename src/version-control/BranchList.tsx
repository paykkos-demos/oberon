import { useMemo, useRef, useState } from "react";
import type { BoxRenderable, ScrollBoxRenderable } from "@opentui/core";
import { ScrollArea } from "../shared/ScrollArea";
import { palette } from "../shared/theme";
import { Tooltip } from "../shared/Tooltip";
import { NO_BARS, useScrollBoxBars } from "../shared/use-scroll-box-bars";
import { useVisibleRows } from "../shared/use-visible-rows";
import { branchColumns, BranchRow, rowWidth } from "./BranchRow";
import type { Branch } from "./read-branches";

interface BranchListProps {
  label: string;
  branches: readonly Branch[];
  /** Shown when there are no branches. */
  emptyText: string;
  selected: string | null;
  onSelect: (ref: string) => void;
  onDelete: (branch: Branch) => void;
}

const ignoreSelect = () => {};

/** A box with branches, which scrolls in both directions. Its size does not depend on them. */
export function BranchList({ label, branches, emptyText, selected, onSelect, onDelete }: BranchListProps) {
  const scrollRef = useRef<ScrollBoxRenderable | null>(null);
  const bars = useScrollBoxBars(scrollRef);
  const { start, end } = useVisibleRows(scrollRef, branches.length);
  const boxRef = useRef<BoxRenderable | null>(null);
  /** The row below the button with the tooltip, inside the frame. */
  const [tooltipTop, setTooltipTop] = useState<number | null>(null);
  const columns = useMemo(() => branchColumns(branches), [branches]);

  return (
    <box
      ref={boxRef}
      border
      borderStyle="rounded"
      borderColor={palette.borderDim}
      title={` ${label} `}
      titleColor={palette.textDim}
      flexGrow={1}
      flexShrink={1}
      flexBasis={0}
      minWidth={0}
      // The tooltip reaches over the other list.
      zIndex={tooltipTop === null ? 0 : 1}
      minHeight={0}
    >
      {branches.length === 0 ? (
        <box flexGrow={1} alignItems="center" justifyContent="center">
          <text fg={palette.muted} selectable={false}>
            {emptyText}
          </text>
        </box>
      ) : (
        <ScrollArea {...bars} focused surface={palette.panel} onSelect={ignoreSelect}>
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
                onSelect={() => onSelect(branch.ref)}
                onDelete={() => onDelete(branch)}
                onTooltip={(screenY) => setTooltipTop(screenY === null ? null : screenY - (boxRef.current?.screenY ?? 0))}
              />
            ))}
            <box height={branches.length - end} flexShrink={0} />
          </scrollbox>
        </ScrollArea>
      )}
      {tooltipTop !== null && <Tooltip text="Delete this branch" top={tooltipTop} left={0} />}
    </box>
  );
}
