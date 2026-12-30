import { useRef } from "react";
import type { MouseEvent } from "@opentui/core";
import { DOUBLE_CLICK_MS } from "../shared/double-click";
import type { ClickModifiers } from "../shared/list-selection";
import { isPrimaryClick } from "../shared/primary-modifier";
import type { TreeEntry } from "./read-directory";

export interface RowActions {
  onToggle: (path: string) => void;
  onOpen: (path: string) => void;
  onPeek: (path: string) => void;
  onRowClick: (path: string, modifiers: ClickModifiers) => void;
  onRowContextMenu: (path: string, x: number, y: number) => void;
  onEmptyClick: () => void;
}

interface Click {
  entry: TreeEntry;
  event: MouseEvent;
  time: number;
}

/**
 * Tells single from double clicks. The first click can close folders and so move the rows. A second
 * click on the same screen line therefore counts for the first row, whatever is there by then.
 */
export function useRowClicks({ onToggle, onOpen, onPeek, onRowClick, onRowContextMenu, onEmptyClick }: RowActions) {
  const lastRef = useRef<Click | null>(null);
  const rowEventRef = useRef<MouseEvent | null>(null);
  const pressedLineRef = useRef<number | null>(null);

  const onPanelMouseDown = (event: MouseEvent) => {
    pressedLineRef.current = event.y;
  };

  const finishDoubleClick = (event: MouseEvent): boolean => {
    const last = lastRef.current;
    if (!last || last.event === event || event.button !== 0) return false;
    lastRef.current = null;
    if (event.y !== last.event.y || Date.now() - last.time >= DOUBLE_CLICK_MS) return false;
    if (last.entry.isDirectory) onToggle(last.entry.path);
    else onOpen(last.entry.path);
    return true;
  };

  const onRowMouseUp = (entry: TreeEntry, event: MouseEvent) => {
    rowEventRef.current = event;
    if (event.button === 2) {
      onRowContextMenu(entry.path, event.x, event.y);
      return;
    }
    // A drag that only ends here, such as a text selection, opens nothing. OpenTUI also keeps the press
    // of a Ctrl+click to itself while something is selected, so that click must still select the row.
    const isPressedHere = pressedLineRef.current === event.y;
    if (isPressedHere && finishDoubleClick(event)) return;
    if (isPressedHere) lastRef.current = { entry, event, time: Date.now() };
    const { shift } = event.modifiers;
    const primary = isPrimaryClick(event.modifiers);
    onRowClick(entry.path, { shift, primary });
    if (isPressedHere && event.button === 0 && !entry.isDirectory && !shift && !primary) onPeek(entry.path);
  };

  const onPanelMouseUp = (event: MouseEvent) => {
    const isEmpty = rowEventRef.current !== event && event.button === 0;
    if (pressedLineRef.current === event.y && !finishDoubleClick(event) && isEmpty) onEmptyClick();
    pressedLineRef.current = null;
  };

  return { onRowMouseUp, onPanelMouseDown, onPanelMouseUp };
}
