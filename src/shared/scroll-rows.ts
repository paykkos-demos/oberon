import type { KeyEvent, ScrollBoxRenderable } from "@opentui/core";

/** How far a key moves in a list with a page of this height, or null for other keys. */
export function rowStep(key: Pick<KeyEvent, "name">, page: number): number | null {
  if (key.name === "up") return -1;
  if (key.name === "down") return 1;
  if (key.name === "pageup") return -page;
  if (key.name === "pagedown") return page;
  if (key.name === "home") return -Infinity;
  return key.name === "end" ? Infinity : null;
}

/** Scrolls by keys. Returns false for other keys, and if all rows are visible. */
export function scrollRows(box: ScrollBoxRenderable, key: Pick<KeyEvent, "name">): boolean {
  const { height } = box.viewport;
  const step = rowStep(key, height);
  const last = box.scrollHeight - height;
  if (step === null || last <= 0) return false;
  box.scrollTop = Math.max(0, Math.min(last, box.scrollTop + step));
  return true;
}
