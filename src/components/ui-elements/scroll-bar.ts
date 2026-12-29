/** What the two panels' scrollbars share: their colors and where the thumb is. */
import { palette } from "../../theme";

/** The interactive parts of a scrollbar: its first arrow, its last arrow, its thumb. */
export type ScrollBarPart = "start" | "end" | "thumb";

/** The color of a part: a hover wins over focus. */
export function partColor(part: ScrollBarPart, hovered: ScrollBarPart | null, focused: boolean): string {
  if (part === hovered) return palette.highlight;
  return focused ? palette.accent : palette.textDim;
}

/**
 * The thumb's position on a track, in half cells, by OpenTUI's own formula.
 *
 * @param length the track's length, in cells
 * @param range how far the content can scroll
 */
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

/** Whether a cell of the track, counted from its start, holds part of the thumb. */
export function isOnThumb(cell: number, { start, size }: { start: number; size: number }): boolean {
  return cell >= Math.floor(start / 2) && cell < Math.ceil((start + size) / 2);
}
