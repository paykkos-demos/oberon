import type { BoxRenderable } from "@opentui/core";

/** A tooltip of a button in a row. The list draws it, because its scrolling part would cut it off. */
export interface RowTooltip {
  text: string;
  button: BoxRenderable;
  /** For a button at the right side. */
  toLeft?: boolean;
}

/** Where it goes inside the frame of the list: in the row below its button. */
export function tooltipPlace({ text, button, toLeft }: RowTooltip, list: BoxRenderable) {
  const top = button.screenY - list.screenY;
  // Without the frame on each side.
  const left = button.screenX - list.screenX - 1;
  return toLeft ? { text, top, right: list.width - 2 - left - button.width } : { text, top, left };
}
