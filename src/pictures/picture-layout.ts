import type { PictureSettings } from "./picture-files";

interface Size {
  width: number;
  height: number;
}

interface LayoutOptions {
  /** In pixels. */
  picture: Size;
  /** The size of a cell in pixels. */
  cell: Size;
  /** The space for the picture and its scrollbars, in cells. */
  area: Size;
  settings: Pick<PictureSettings, "zoom" | "centerX" | "centerY">;
}

/** All of it in cells, except for the scale. */
export interface PictureLayout {
  scale: number;
  /** The size of the whole picture. */
  full: Size;
  /** The size of the part on screen. */
  shown: Size;
  /** Where that part starts. */
  scroll: { x: number; y: number };
}

/** Small pictures are enlarged to this many pixels, unless the user chooses a size. */
const COMFORTABLE_SIZE = 256;
const ZOOM_STEPS = [0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.5, 2, 3, 5, 7, 10, 15, 20, 30];

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

/** The next larger size for `direction` 1, the next smaller one for -1. */
export function zoomStep(scale: number, direction: 1 | -1): number {
  // So that a step that was rounded does not count twice.
  const isBeyond = (step: number) => (step / scale - 1) * direction > 0.01;
  const steps = ZOOM_STEPS.filter(isBeyond);
  return (direction === 1 ? steps[0] : steps.at(-1)) ?? scale;
}

function fittingScale({ picture, cell, area }: LayoutOptions): number {
  const largest = Math.min((area.width * cell.width) / picture.width, (area.height * cell.height) / picture.height);
  return Math.min(largest, Math.max(1, COMFORTABLE_SIZE / Math.max(picture.width, picture.height)));
}

/** The size in whole cells. The side that is shorter in cells decides, because rounding it would distort the picture more. */
function sizeInCells({ picture, cell }: LayoutOptions, scale: number): Size {
  const width = (picture.width * scale) / cell.width;
  const height = (picture.height * scale) / cell.height;
  if (height <= width) {
    const rows = Math.max(1, Math.round(height));
    return { width: Math.max(1, Math.round((width * rows) / height)), height: rows };
  }
  const columns = Math.max(1, Math.round(width));
  return { width: columns, height: Math.max(1, Math.round((height * columns) / width)) };
}

export function layoutPicture(options: LayoutOptions): PictureLayout {
  const { area, settings } = options;
  const scale = settings.zoom ?? fittingScale(options);
  const full = sizeInCells(options, scale);
  if (settings.zoom === null) {
    full.width = Math.min(full.width, area.width);
    full.height = Math.min(full.height, area.height);
  }
  // Each bar takes a cell from the other direction, which can make the other bar necessary too.
  const isTooWide = full.width > area.width || (full.height > area.height && full.width > area.width - 1);
  const isTooHigh = full.height > area.height - (isTooWide ? 1 : 0);
  const shown = {
    width: Math.min(full.width, Math.max(1, area.width - (isTooHigh ? 1 : 0))),
    height: Math.min(full.height, Math.max(1, area.height - (isTooWide ? 1 : 0))),
  };
  const start = (center: number, whole: number, part: number) =>
    clamp(Math.round(center * whole - part / 2), 0, whole - part);
  const scroll = {
    x: start(settings.centerX, full.width, shown.width),
    y: start(settings.centerY, full.height, shown.height),
  };
  return { scale, full, shown, scroll };
}

/** The pixels of an image that belong to the part on screen. */
export function visiblePart({ full, shown, scroll }: PictureLayout, image: Size) {
  const along = (start: number, length: number, whole: number, pixels: number) => {
    const from = Math.min(Math.round((start / whole) * pixels), pixels - 1);
    return { from, length: Math.max(1, Math.round(((start + length) / whole) * pixels) - from) };
  };
  const x = along(scroll.x, shown.width, full.width, image.width);
  const y = along(scroll.y, shown.height, full.height, image.height);
  return { left: x.from, top: y.from, width: x.length, height: y.length };
}
