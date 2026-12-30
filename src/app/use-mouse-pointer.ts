import { useEffect, useRef } from "react";
import type { MouseEvent, MousePointerStyle } from "@opentui/core";
import { useRenderer } from "@opentui/react";
import { pointerFor } from "../shared/mouse-pointer";
import { showPointer } from "./show-pointer";

/**
 * Handles the mouse moves of the whole app. Moves with a pressed button are drags and do not arrive
 * here, so a drag keeps the pointer it started with.
 */
export function useMousePointer(): (event: MouseEvent) => void {
  const renderer = useRenderer();
  const shownRef = useRef<MousePointerStyle>("default");

  useEffect(
    () => () => {
      if (!renderer.isDestroyed) showPointer(renderer, "default");
    },
    [renderer],
  );

  return (event) => {
    const pointer = pointerFor(event);
    if (pointer === shownRef.current) return;
    shownRef.current = pointer;
    showPointer(renderer, pointer);
  };
}
