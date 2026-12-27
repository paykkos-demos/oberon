/**
 * A textarea renderable whose pointer-driven scrolling is independent of the
 * caret: scrolling the viewport moves the window over the document, but the
 * cursor stays anchored to its document position.
 *
 * The stock `<textarea>` couples the two. Its scroll handler always calls
 * `editorView.setViewport(..., moveCursor = true)`, which drags the caret along
 * with the viewport, and it nudges the caret toward the viewport edge after
 * every wheel step via `_keepCursorOutside`. This subclass rewrites both
 * decisions without touching anything else:
 *
 *  - `handleScroll` keeps the base class's offset math and clamping, but every
 *    `setViewport` call passes `moveCursor = false`, so the viewport moves and
 *    the caret does not.
 *  - `onMouseEvent` runs the same wheel step, but drops the `_keepCursorOutside`
 *    nudge on both the scroll and the press, so nothing ever pulls the caret.
 *  - `onUpdate` re-checks, every frame, whether the caret's line is still inside
 *    the visible window, and toggles the native `showCursor` option to match.
 *    The stock editor paints the caret whenever `showCursor` is on, clamping it
 *    to the viewport edge when its line has scrolled away, so the caret "sticks"
 *    on the edge instead of disappearing. Hiding it the moment its line leaves
 *    the window — and showing it again the moment it returns — is what makes the
 *    caret behave like a real editor's: gone when you scroll it out of sight.
 *
 * Everything else — the native `EditBuffer` and `EditorView`, text layout,
 * wrapping, measurement, keybindings, mouse selection, clipboard, placeholder,
 * focus and blur — is inherited from `TextareaRenderable` untouched. This is a
 * policy override on the integration layer, not a reimplementation of the
 * editing engine.
 */
import { TextareaRenderable, type MouseEvent, type ScrollInfo, type Renderable } from "@opentui/core";
import { extend } from "@opentui/react";

/**
 * The wheel's axis, with Shift applied the way the stock editor applies it:
 * holding Shift swaps the vertical and horizontal axes, so a vertical wheel
 * becomes a horizontal scroll. The stock module keeps this a private function;
 * it is reproduced here because the base class does not export it and the
 * override needs the same axis resolution.
 */
function wheelDirection(event: { scroll?: ScrollInfo; modifiers?: { shift: boolean } }): ScrollInfo["direction"] | undefined {
  const direction = event.scroll?.direction;
  if (!direction || !event.modifiers?.shift) return direction;
  return direction === "up" ? "left" : direction === "down" ? "right" : direction === "right" ? "down" : "up";
}

/**
 * A one-shot guard so a single wheel event scrolls one renderable, not every
 * editor view nested under the pointer. The stock module keeps this a private
 * WeakMap keyed on the event; the same map is reproduced here, scoped to this
 * module, because the base class does not export it.
 *
 * The value is typed as the `Renderable` base, which is what the parent chain
 * actually produces: every scroller's `.parent` is a `Renderable`, so walking
 * the chain with `.parent` keeps the same type and the loop reassigns cleanly.
 */
const scrollTakers = new WeakMap<object, Renderable>();

function scrollOnce(event: object, scroller: Renderable, scroll: () => boolean): void {
  for (let node = scrollTakers.get(event) ?? null; node; node = node.parent) {
    if (node === scroller) return;
  }
  if (scroll()) {
    scrollTakers.set(event, scroller);
  }
}

/**
 * The editor panel's textarea, with viewport scrolling decoupled from the caret.
 *
 * It is registered under the tag `independent-scroll-editor` so the React
 * reconciler can instantiate it in place of `<textarea>`.
 */
export class IndependentScrollEditor extends TextareaRenderable {
  /**
   * Move the viewport by the wheel's delta without moving the caret. The offset
   * math and the clamping to the scrollable range are the stock editor's; only
   * the `moveCursor` flag changes, from `true` to `false`, on every axis.
   */
  protected handleScroll(event: MouseEvent): void {
    if (!event.scroll) return;
    const { delta } = event.scroll;
    const direction = wheelDirection(event);
    const viewport = this.editorView.getViewport();

    if (direction === "up") {
      const newOffsetY = Math.max(0, viewport.offsetY - delta);
      this.editorView.setViewport(viewport.offsetX, newOffsetY, viewport.width, viewport.height, false);
      this.requestRender();
    } else if (direction === "down") {
      const totalVirtualLines = this.editorView.getTotalVirtualLineCount();
      const maxOffsetY = Math.max(0, totalVirtualLines - viewport.height);
      const newOffsetY = Math.min(viewport.offsetY + delta, maxOffsetY);
      this.editorView.setViewport(viewport.offsetX, newOffsetY, viewport.width, viewport.height, false);
      this.requestRender();
    }

    if (this._wrapMode === "none") {
      if (direction === "left") {
        const newOffsetX = Math.max(0, viewport.offsetX - delta);
        this.editorView.setViewport(newOffsetX, viewport.offsetY, viewport.width, viewport.height, false);
        this.requestRender();
      } else if (direction === "right") {
        const maxOffsetX = Math.max(0, this.lineInfo.lineWidthColsMax - viewport.width);
        const newOffsetX = Math.min(viewport.offsetX + delta, Math.max(viewport.offsetX, maxOffsetX));
        this.editorView.setViewport(newOffsetX, viewport.offsetY, viewport.width, viewport.height, false);
        this.requestRender();
      }
    }
  }

  /**
   * The base class routes a wheel step through `scrollOnce` and then nudges the
   * caret toward the viewport edge with `_keepCursorOutside`, and nudges it again
   * on a press. This override runs the same wheel step but drops both nudges, so
   * scrolling never moves the caret. A press is left to the selection machinery;
   * it no longer re-anchors the caret.
   */
  protected onMouseEvent(event: MouseEvent): void {
    if (event.type === "scroll") {
      scrollOnce(event, this, () => {
        const before = this.editorView.getViewport();
        this.handleScroll(event);
        const after = this.editorView.getViewport();
        return after.offsetX !== before.offsetX || after.offsetY !== before.offsetY;
      });
    }
  }

  /**
   * The stock editor paints the caret whenever `showCursor` is on, and when the
   * caret's line has scrolled out of the visible window it clamps the caret to the
   * viewport edge, so it never truly disappears — it "sticks" on the edge. This
   * override turns that off. Every frame it re-checks whether the caret's line is
   * still inside the visible window and toggles the native `showCursor` option to
   * match, so the caret vanishes the moment it is scrolled out of sight and
   * reappears the moment it comes back, instead of clinging to the edge.
   *
   * The check is pure geometry. The caret sits on a logical line, and the viewport
   * shows a window of lines starting at the scroll offset. With `wrapMode = "none"`
   * (what the panel configures) there is no wrapping, so a visual line is a logical
   * line and the window is `[offsetY, offsetY + height)`. The caret is visible
   * exactly when its logical line falls inside that window.
   *
   * The base class's `onUpdate` runs the selection auto-scroll, so it is called
   * first to keep that behavior; the visibility sync then layers on top without
   * touching any of it.
   */
  protected onUpdate(deltaTime: number): void {
    super.onUpdate(deltaTime);
    this._syncCaretVisibility();
  }

  /**
   * Compares the caret's line against the visible window and toggles the native
   * `showCursor` option to match. The setter is a no-op when the value is
   * unchanged, so this never schedules a render on its own; a frame only repaints
   * when the caret actually crossed the boundary.
   */
  private _syncCaretVisibility(): void {
    const { offsetY, height } = this.editorView.getViewport();
    const { row } = this.logicalCursor;
    const visible = row >= offsetY && row < offsetY + height;
    if (this.showCursor !== visible) {
      this.showCursor = visible;
    }
  }
}

// Register the custom element so the reconciler can instantiate it in place of
// `<textarea>`. This runs once, when the module is first imported.
extend({ "independent-scroll-editor": IndependentScrollEditor });
