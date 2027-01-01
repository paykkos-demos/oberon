import type { RefObject } from "react";
import { RGBA, type BoxRenderable, type OptimizedBuffer } from "@opentui/core";
import { textPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";
import type { ChangedText } from "./ChangedText";
import type { DiffLine } from "./file-diff";
import { LINE_COLORS } from "./line-colors";

const SIGNS = {
  added: { text: "+", color: RGBA.fromHex(palette.gitAdded) },
  removed: { text: "-", color: RGBA.fromHex(palette.gitDeleted) },
};
/** The sign, and the gaps before it and behind it. */
const SIGN_WIDTH = 3;
const NUMBER_COLORS = { focused: RGBA.fromHex(palette.textDim), unfocused: RGBA.fromHex(palette.muted) };

interface ChangeNumbersProps {
  lines: readonly DiffLine[];
  textRef: RefObject<ChangedText | null>;
  focused: boolean;
}

/** The old and the new number of each line, and a sign for those that were added or removed. */
export function ChangeNumbers({ lines, textRef, focused }: ChangeNumbersProps) {
  const digits = String(lines.length).length;
  const width = 2 * digits + 1 + SIGN_WIDTH;
  const numberText = (value: number | undefined) => String(value ?? "").padStart(digits);

  // Drawn by hand in the same frame as the text. With elements, the colors would follow a moment later while it scrolls.
  function draw(this: BoxRenderable, buffer: OptimizedBuffer) {
    const offset = textRef.current?.editorView.getViewport().offsetY ?? 0;
    for (const [row, { kind, before, after }] of lines.slice(offset, offset + this.height).entries()) {
      const y = this.y + row;
      const background = LINE_COLORS[kind];
      if (background) buffer.fillRect(this.x, y, width, 1, background);
      const numbers = `${numberText(before)} ${numberText(after)}`;
      buffer.drawText(numbers, this.x, y, focused ? NUMBER_COLORS.focused : NUMBER_COLORS.unfocused);
      if (kind !== "same") buffer.drawText(SIGNS[kind].text, this.x + width - 2, y, SIGNS[kind].color);
    }
  }

  return <box ref={textPointer} width={width} flexShrink={0} renderAfter={draw} />;
}
