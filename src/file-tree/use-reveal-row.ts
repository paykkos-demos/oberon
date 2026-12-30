import { useEffect, type RefObject } from "react";
import type { ScrollBoxRenderable } from "@opentui/core";
import { useLatest } from "../shared/use-latest";
import type { TreeEntry } from "./read-directory";
import { rowColumns } from "./row-layout";
import type { TreeReveal } from "./selection-store";

const MARGIN_ROWS = 3;

/** The smallest scroll that shows `start` to `end`. When both do not fit, `start` wins. */
function scrollToShow(start: number, end: number, offset: number, size: number): number {
  return Math.max(0, Math.min(start, Math.max(offset, end - size)));
}

export function useRevealRow(
  scrollRef: RefObject<ScrollBoxRenderable | null>,
  entries: TreeEntry[],
  reveal: TreeReveal | null,
): void {
  const entriesRef = useLatest(entries);

  useEffect(() => {
    const box = scrollRef.current;
    if (!reveal || !box) return;
    // Rows of folders that were just opened have no place until the next layout.
    box.afterLayout(() => {
      const row = entriesRef.current.findIndex((entry) => entry.path === reveal.path);
      if (row === -1) return;
      const { width, height } = box.viewport;
      const margin = Math.min(MARGIN_ROWS, Math.max(0, Math.floor((height - 1) / 2)));
      const { start, end } = rowColumns(entriesRef.current[row]);
      box.scrollTop = scrollToShow(row - margin, row + 1 + margin, box.scrollTop, height);
      box.scrollLeft = scrollToShow(start, end, box.scrollLeft, width);
    });
  }, [entriesRef, reveal, scrollRef]);
}
