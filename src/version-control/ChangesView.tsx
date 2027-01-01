import { useEffect, useRef } from "react";
import type { MouseEvent, ScrollBoxRenderable } from "@opentui/core";
import type { ClickModifiers } from "../shared/list-selection";
import { isPrimaryClick } from "../shared/primary-modifier";
import { DOUBLE_CLICK_MS } from "../shared/double-click";
import { ScrollArea } from "../shared/ScrollArea";
import { palette } from "../shared/theme";
import { useLatest } from "../shared/use-latest";
import { NO_BARS, useScrollBoxBars } from "../shared/use-scroll-box-bars";
import type { ChangeGroupId } from "./change-groups-store";
import type { ChangeRow, FileChangeRow } from "./change-rows";
import { FileRow } from "./FileRow";
import { GroupRow } from "./GroupRow";
import { useVisibleRows } from "../shared/use-visible-rows";

export interface ChangesViewProps {
  rows: ChangeRow[];
  /** Shown when there are no rows. */
  emptyText: string;
  selected: ReadonlySet<string>;
  cursor: string | null;
  focused: boolean;
  onToggle: (group: ChangeGroupId) => void;
  onRowClick: (key: string, modifiers: ClickModifiers) => void;
  /** A single click on a file, without Shift, Cmd or Ctrl. */
  onPeek: (row: FileChangeRow) => void;
  /** A double-click on a file. */
  onOpen: (row: FileChangeRow) => void;
  onEmptyClick: () => void;
  onSelect: () => void;
}

export function ChangesView(props: ChangesViewProps) {
  const { rows, emptyText, selected, cursor, focused, onToggle, onRowClick, onPeek, onOpen, onEmptyClick, onSelect } = props;
  const surface = focused ? palette.surfaceFocus : palette.panel;
  const scrollRef = useRef<ScrollBoxRenderable | null>(null);
  const bars = useScrollBoxBars(scrollRef);
  const { start, end } = useVisibleRows(scrollRef, rows.length);
  const rowsRef = useLatest(rows);
  const rowEventRef = useRef<MouseEvent | null>(null);
  const pressedLineRef = useRef<number | null>(null);
  const lastClickRef = useRef({ key: "", time: 0 });

  // Only when the cursor moves, not when a change on disk moves its row.
  useEffect(() => {
    const box = scrollRef.current;
    const cursorRow = rowsRef.current.findIndex((row) => row.key === cursor);
    if (!box || cursorRow === -1 || box.viewport.height <= 0) return;
    box.scrollTop = Math.min(cursorRow, Math.max(box.scrollTop, cursorRow + 1 - box.viewport.height));
  }, [cursor, rowsRef]);

  const handleRowClick = (row: FileChangeRow, event: MouseEvent) => {
    rowEventRef.current = event;
    const modifiers = { shift: event.modifiers.shift, primary: isPrimaryClick(event.modifiers) };
    onRowClick(row.key, modifiers);
    // A text selection dragged out of the editor can end here, and opens nothing.
    if (pressedLineRef.current !== event.y || modifiers.shift || modifiers.primary) return;
    const last = lastClickRef.current;
    const isDouble = last.key === row.key && Date.now() - last.time < DOUBLE_CLICK_MS;
    lastClickRef.current = isDouble ? { key: "", time: 0 } : { key: row.key, time: Date.now() };
    if (isDouble) onOpen(row);
    else onPeek(row);
  };

  if (rows.length === 0) {
    return (
      <box flexGrow={1} paddingX={1} alignItems="center" justifyContent="center">
        <text fg={palette.muted}>{emptyText}</text>
      </box>
    );
  }

  return (
    <ScrollArea {...bars} focused={focused} surface={surface} onSelect={onSelect}>
      <box flexGrow={1} flexShrink={1} flexBasis={0} minHeight={0} paddingX={1}>
        <scrollbox
          ref={scrollRef}
          scrollY
          flexGrow={1}
          scrollbarOptions={NO_BARS}
          onMouseDown={(event) => {
            pressedLineRef.current = event.y;
          }}
          onMouseUp={(event) => {
            const isPressedHere = pressedLineRef.current === event.y;
            pressedLineRef.current = null;
            if (isPressedHere && event.button === 0 && rowEventRef.current !== event) onEmptyClick();
          }}
        >
          <box height={start} flexShrink={0} />
          {rows.slice(start, end).map((row) =>
            "group" in row ? (
              <GroupRow
                key={row.key}
                label={row.label}
                count={row.count}
                open={row.open}
                onToggle={() => onToggle(row.group)}
              />
            ) : (
              <FileRow
                key={row.key}
                change={row.change}
                background={surface}
                selected={selected.has(row.key)}
                cursor={row.key === cursor}
                onClick={(event) => handleRowClick(row, event)}
              />
            ),
          )}
          <box height={rows.length - end} flexShrink={0} />
        </scrollbox>
      </box>
    </ScrollArea>
  );
}
