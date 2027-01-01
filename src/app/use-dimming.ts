import { useEffect } from "react";
import type { OptimizedBuffer, Renderable } from "@opentui/core";
import { useRenderer } from "@opentui/react";
import { useBrightness, useOverlayStore } from "../shared/overlay-store";

/** Scales red, green and blue, and keeps the alpha. */
function brightnessMatrix(value: number): Float32Array {
  return new Float32Array([value, 0, 0, 0, 0, value, 0, 0, 0, 0, value, 0, 0, 0, 0, 1]);
}

/** Three numbers for each cell outside the overlays: its column, its row, and the full strength. */
function cellsOutsideOverlays(columns: number, rows: number): Float32Array {
  const { overlays } = useOverlayStore.getState();
  const cells: number[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const isCovered = overlays.some(
        (box) => x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height,
      );
      if (!isCovered) cells.push(x, y, 1);
    }
  }
  return new Float32Array(cells);
}

/** Whether an element is in the overlay that was opened last, such as the text field of a modal without a menu above it. */
function isInTopOverlay(element: Renderable | null): boolean {
  const top = useOverlayStore.getState().overlays.at(-1);
  for (let each = element; each; each = each.parent) if (each === top) return true;
  return false;
}

/** Darkens the finished frame around open overlays, and hides a caret behind them. Icons are not part of it, `iconPng` darkens them. */
export function useDimming(): void {
  const renderer = useRenderer();
  const brightness = useBrightness();

  useEffect(() => {
    if (brightness === 1) return;
    const matrix = brightnessMatrix(brightness);
    const dim = (buffer: OptimizedBuffer) => {
      buffer.colorMatrix(matrix, cellsOutsideOverlays(buffer.width, buffer.height));
      // The terminal draws the caret above everything, also above the overlays. The next frame without them
      // shows it again.
      if (!isInTopOverlay(renderer.currentFocusedRenderable)) renderer.setCursorPosition(0, 0, false);
    };
    renderer.addPostProcessFn(dim);
    renderer.requestRender();
    return () => {
      renderer.removePostProcessFn(dim);
      if (!renderer.isDestroyed) renderer.requestRender();
    };
  }, [renderer, brightness]);
}
