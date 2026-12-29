import { parseColor, type MouseEvent, type OptimizedBuffer, type RGBA, type ScrollBoxRenderable } from "@opentui/core";
import { isOnThumb, partColor, thumbSpan, type ScrollBarPart } from "../shared/scroll-bar";

type ScrollBoxBar = ScrollBoxRenderable["verticalScrollBar"];

function thumbOf(bar: ScrollBoxBar, trackLength: number) {
  return thumbSpan(trackLength, bar.viewportSize, bar.scrollSize - bar.viewportSize, bar.scrollPosition);
}

export function partAt(bar: ScrollBoxBar, event: MouseEvent): ScrollBarPart | "track" | null {
  const { x, y, width, height } = bar;
  if (!bar.visible || event.x < x || event.x >= x + width || event.y < y || event.y >= y + height) return null;
  const vertical = bar.orientation === "vertical";
  const length = vertical ? height : width;
  const cell = vertical ? event.y - y : event.x - x;
  if (cell === 0) return "start";
  if (cell === length - 1) return "end";
  return isOnThumb(cell - 1, thumbOf(bar, length - 2)) ? "thumb" : "track";
}

export function paintSlimTrack(
  bar: ScrollBoxBar,
  buffer: OptimizedBuffer,
  thumbColor: string,
  trackColor: string,
  surface: RGBA,
): void {
  const length = bar.width - 2;
  const thumb = thumbOf(bar, length);
  for (let i = 0; i < length; i++) {
    const char = i === 0 ? "▗" : i === length - 1 ? "▖" : "▄";
    buffer.setCell(bar.x + 1 + i, bar.y, char, parseColor(isOnThumb(i, thumb) ? thumbColor : trackColor), surface);
  }
}

export function paintHoveredArrow(
  bar: ScrollBoxBar,
  buffer: OptimizedBuffer,
  hovered: ScrollBarPart | null,
  focused: boolean,
  surface: RGBA,
): void {
  if (!bar.visible || (hovered !== "start" && hovered !== "end")) return;
  const [startArrow, endArrow] = bar.orientation === "vertical" ? ["▲", "▼"] : ["◀", "▶"];
  const color = parseColor(partColor(hovered, hovered, focused));
  if (hovered === "start") buffer.setCell(bar.x, bar.y, startArrow, color, surface);
  else buffer.setCell(bar.x + bar.width - 1, bar.y + bar.height - 1, endArrow, color, surface);
}
