import { iconColor } from "./icon-color";
import { palette } from "./theme";

export type ScrollBarPart = "start" | "end" | "thumb";

export function partColor(part: ScrollBarPart, hovered: ScrollBarPart | null, focused: boolean): string {
  return iconColor(part === hovered, focused ? palette.accent : palette.textDim);
}

export function thumbSpan(
  length: number,
  viewport: number,
  range: number,
  position: number,
): { start: number; size: number } {
  const halves = 2 * length;
  if (range <= 0) return { start: 0, size: halves };
  const size = Math.max(1, Math.floor((halves * viewport) / (range + viewport)));
  return { start: Math.round((position / range) * (halves - size)), size };
}

export function isOnThumb(cell: number, { start, size }: { start: number; size: number }): boolean {
  return cell >= Math.floor(start / 2) && cell < Math.ceil((start + size) / 2);
}

export interface ScrollBarHover {
  x: ScrollBarPart | null;
  y: ScrollBarPart | null;
}

export const NO_HOVER: ScrollBarHover = { x: null, y: null };
