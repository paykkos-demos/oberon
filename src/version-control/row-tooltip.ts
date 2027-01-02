import type { BoxRenderable } from "@opentui/core";

/** A tooltip of a button in a row. The list draws it, because its scrolling part would cut it off. */
export interface RowTooltip {
  text: string;
  button: BoxRenderable;
  /** For a button at the right side. */
  toLeft?: boolean;
}

const HEIGHT = 3;

/** Where it goes inside the list, which can have a `frame` on each side: in the row below its button, or above it at the end of the list. */
export function tooltipPlace({ text, button, toLeft }: RowTooltip, list: BoxRenderable, frame = 1) {
  const row = button.screenY - list.screenY;
  const top = (row + 1 + HEIGHT > list.height && row >= HEIGHT ? row - HEIGHT : row + 1) - frame;
  const left = button.screenX - list.screenX - frame;
  return toLeft ? { text, top, right: list.width - 2 * frame - left - button.width } : { text, top, left };
}
