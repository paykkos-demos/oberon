import {
  ScrollBarRenderable,
  parseColor,
  type MouseEvent,
  type OptimizedBuffer,
  type SliderRenderable,
} from "@opentui/core";
import { extend } from "@opentui/react";
import { isOnThumb, thumbSpan, type ScrollBarPart } from "../shared/scroll-bar";

extend({ "scroll-bar": ScrollBarRenderable });

interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

function isInside({ x, y, width, height }: Area, event: MouseEvent): boolean {
  return event.x >= x && event.x < x + width && event.y >= y && event.y < y + height;
}

export function syncBar(
  bar: ScrollBarRenderable | null,
  scrollSize: number,
  viewportSize: number,
  position: number,
): void {
  if (!bar) return;
  bar.scrollSize = scrollSize;
  bar.viewportSize = viewportSize;
  bar.scrollPosition = position;
  const { slider } = bar;
  if (scrollSize > viewportSize && slider.viewPortSize !== viewportSize) {
    const range = slider.max;
    slider.max = scrollSize;
    slider.viewPortSize = viewportSize;
    slider.max = range;
  }
}

export function partAt(bar: ScrollBarRenderable, event: MouseEvent): ScrollBarPart | null {
  const { startArrow, endArrow, slider } = bar;
  if (isInside(startArrow, event)) return "start";
  if (isInside(endArrow, event)) return "end";
  if (!isInside(slider, event)) return null;
  const vertical = bar.orientation === "vertical";
  const length = vertical ? slider.height : slider.width;
  const cell = vertical ? event.y - slider.y : event.x - slider.x;
  const span = thumbSpan(length, slider.viewPortSize, slider.max - slider.min, slider.value - slider.min);
  return isOnThumb(cell, span) ? "thumb" : null;
}

export function paintSlimTrack(slider: SliderRenderable, buffer: OptimizedBuffer, surface: string): void {
  const { x, y, width, min, max, value, viewPortSize } = slider;
  const span = thumbSpan(width, viewPortSize, max - min, value - min);
  const cells = Math.ceil(span.size / 2);
  const start = Math.min(width - cells, Math.floor(span.start / 2));
  const background = parseColor(surface);
  for (let i = 0; i < width; i++) {
    const inThumb = i >= start && i < start + cells;
    buffer.setCell(x + i, y, "▄", inThumb ? slider.foregroundColor : slider.backgroundColor, background);
  }
}
