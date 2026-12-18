/**
 * The repaint token adapter: the public face of the repaint store.
 *
 * The repaint token is a counter in its own Zustand store
 * (`src/store/repaint.ts`) that forces the icon images to repaint after a
 * terminal resize, without unmounting anything. This module is a thin adapter
 * that re-exports the store's public API, so existing consumers (the panels,
 * the rasterizer) keep importing from the same path they always have.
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
 * The store holds a counter (the "repaint token"). A debounced resize bumps it,
 * and the token is folded into the icon cache key, so a bump invalidates the
 * memo and forces a fresh rasterization — a new `Uint8Array` reference. The new
 * reference reaches `<image>`, the reconciler's reference-equality check sees the
 * change, and the `source` setter reconfigures (re-decodes / re-uploads) the
 * image. Nothing unmounts, so every piece of panel state — a scrolled editor, an
 * edited buffer, an open folder in the tree, which panel has focus — survives.
 */
export {
  getRepaintToken,
  subscribeRepaint,
  bumpRepaint,
  useRepaintToken,
} from "../store/repaint";