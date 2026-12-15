/**
 * The repaint token: a module-level counter that forces the icon images to
 * repaint after a terminal resize, without unmounting anything.
 *
 * ## Why this exists
 *
 * OpenTUI's native resize path re-lays-out the renderable tree and repaints, but
 * it never reconfigures the image renderables — `setNativeSceneImage` is not
 * re-called on resize, and the `source` setter early-returns when the incoming
 * value is `===` the one already stored. On terminals that do not re-emit image
 * data across a full repaint (iTerm2), the icons stay unpainted after a resize.
 *
 * A plain React re-render cannot fix this on its own either: the reconciler only
 * calls the `source` setter when the incoming prop is a *different reference*, and
 * the icon PNGs are memoized by reference, so a re-render hands `<image>` the
 * same bytes and the setter skips reconfigure.
 *
 * ## The mechanism
 *
 * This store holds a counter (the "repaint token"). A debounced resize bumps it,
 * and the token is folded into the icon cache key, so a bump invalidates the
 * memo and forces a fresh rasterization — a new `Uint8Array` reference. The new
 * reference reaches `<image>`, the reconciler's reference-equality check sees the
 * change, and the `source` setter reconfigures (re-decodes / re-uploads) the
 * image. Nothing unmounts, so every piece of panel state — a scrolled editor, an
 * edited buffer, an open folder in the tree, which panel has focus — survives.
 */
import { useSyncExternalStore } from "react";

/** The current token. Bumped on each debounced resize. */
let token = 0;

/** Listeners notified on each bump; each is a React component's re-render trigger. */
const listeners = new Set<() => void>();

/**
 * The current repaint token. Folded into the icon cache key, so a change in the
 * token invalidates the memoized PNGs and forces a fresh rasterization.
 */
export function getRepaintToken(): number {
  return token;
}

/**
 * Subscribe to token bumps. Returns an unsubscribe function, suitable for passing
 * straight to `useSyncExternalStore`.
 */
export function subscribeRepaint(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Bump the token and notify every listener, forcing subscribed components to
 * re-render and the icon cache to be invalidated. Called from a debounced resize
 * handler so the rasterizer runs once per settled resize, not once per raw size
 * change during a drag.
 */
export function bumpRepaint(): void {
  token += 1;
  for (const listener of listeners) {
    listener();
  }
}

/**
 * Subscribe the calling component to the repaint token. Any bump re-renders it, so
 * it recomputes its icon sources against the new token and the `<image>` elements
 * receive a fresh reference. The token value itself is not consumed — the
 * re-render is the point.
 */
export function useRepaintToken(): void {
  useSyncExternalStore(subscribeRepaint, getRepaintToken);
}