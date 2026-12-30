import { useState, type RefObject } from "react";
import type { ScrollBoxRenderable } from "@opentui/core";
import { useAnimationTick } from "@opentui/react";

const POLL_FPS = 30;
/** Rows are added and removed in blocks, with one block to spare on both sides. */
const BLOCK = 20;

/**
 * The part of a long list that has to be mounted. There can be thousands of changed files or
 * search results, and mounting a row for each would freeze the app. Every row must be one cell high.
 */
export function useVisibleRows(scrollRef: RefObject<ScrollBoxRenderable | null>, count: number) {
  const [{ first, size }, setRange] = useState({ first: 0, size: 2 * BLOCK });

  useAnimationTick(POLL_FPS, () => {
    const box = scrollRef.current;
    if (!box || box.viewport.height <= 0) return;
    const next = {
      first: Math.max(0, (Math.floor(box.scrollTop / BLOCK) - 1) * BLOCK),
      size: (Math.ceil(box.viewport.height / BLOCK) + 3) * BLOCK,
    };
    setRange((last) => (last.first === next.first && last.size === next.size ? last : next));
  });

  const start = Math.min(first, count);
  const end = Math.min(first + size, count);
  return { start, end };
}
