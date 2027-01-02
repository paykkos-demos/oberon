import { createContext, useContext, useLayoutEffect, useRef } from "react";
import type { BoxRenderable } from "@opentui/core";
import { create } from "zustand";
import { BACKDROP_BRIGHTNESS } from "./theme";

interface OverlayState {
  /** The open menus and tooltips. While there are any, everything else is dimmed. */
  overlays: readonly BoxRenderable[];
}

export const useOverlayStore = create<OverlayState>(() => ({ overlays: [] }));

const brightnessOf = ({ overlays }: OverlayState) => (overlays.length > 0 ? BACKDROP_BRIGHTNESS : 1);

export const getBrightness = () => brightnessOf(useOverlayStore.getState());
export const useBrightness = () => useOverlayStore(brightnessOf);

/** Whether the modal around an element is covered by another one. Null outside of modals. */
export const CoveredContext = createContext<boolean | null>(null);

/** The brightness of a picture, which the filter over the app does not reach. In the top modal, it is not dimmed. */
export function useOwnBrightness(): number {
  const brightness = useBrightness();
  return useContext(CoveredContext) === false ? 1 : brightness;
}

/** Dims the app for as long as the component is mounted, except for the box that gets the ref. That one is dimmed too while it `isCovered` by another. */
export function useOverlay(isCovered = false) {
  const ref = useRef<BoxRenderable>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box || isCovered) return;
    useOverlayStore.setState(({ overlays }) => ({ overlays: [...overlays, box] }));
    return () => useOverlayStore.setState(({ overlays }) => ({ overlays: overlays.filter((each) => each !== box) }));
  }, [isCovered]);
  return ref;
}
