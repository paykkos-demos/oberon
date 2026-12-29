
import {
  TextareaRenderable,
  type KeyEvent,
  type MouseEvent,
  type PasteEvent,
  type Renderable,
  type ScrollInfo,
  type Selection,
} from "@opentui/core";
import { extend } from "@opentui/react";

function wheelDirection(event: { scroll?: ScrollInfo; modifiers?: { shift: boolean } }): ScrollInfo["direction"] | undefined {
  const direction = event.scroll?.direction;
  if (!direction || !event.modifiers?.shift) return direction;
  return direction === "up" ? "left" : direction === "down" ? "right" : direction === "right" ? "down" : "up";
}

const scrollTakers = new WeakMap<object, Renderable>();

function scrollOnce(event: object, scroller: Renderable, scroll: () => boolean): void {
  for (let node = scrollTakers.get(event) ?? null; node; node = node.parent) {
    if (node === scroller) return;
  }
  if (scroll()) {
    scrollTakers.set(event, scroller);
  }
}

export type ScrollAxis = "x" | "y";

export class IndependentScrollEditor extends TextareaRenderable {
  private _viewportHeld = false;
  private _restoring: { x: number; y: number } | null = null;

  /**
   * Keep the viewport where the wheel or the scrollbar puts it. On every render the native
   * view scrolls back to the caret unless a selection exists, so the hold is an
   * empty selection, as a plain click leaves behind: it selects and paints nothing. It
   * lasts until the next key or paste the editor handles, or a new selection.
   */
  holdViewport(): void {
    this._viewportHeld = true;
    this._restoring = null;
    this._applyHold();
  }

  /** Scroll one axis to a fraction (0..1) of its range, leaving the caret alone. */
  scrollToFraction(axis: ScrollAxis, fraction: number): void {
    this._scrollAxisTo(axis, Math.round(fraction * this._maxOffset(axis)));
  }

  /** Scroll one axis by a number of lines or columns, leaving the caret alone. */
  scrollByCells(axis: ScrollAxis, delta: number): void {
    const { offsetX, offsetY } = this.editorView.getViewport();
    this._scrollAxisTo(axis, (axis === "y" ? offsetY : offsetX) + delta);
  }

  /**
   * Put the viewport back at a saved offset, leaving the caret alone. The size
   * can still change right after a file loads (its gutter and tracks are laid out
   * a tick later), so the offset is re-applied on resize until the next scroll.
   */
  restoreScroll(x: number, y: number): void {
    this.holdViewport();
    this._restoring = { x, y };
    this._applyRestore();
  }

  private _applyRestore(): void {
    if (!this._restoring) return;
    const { x, y } = this._restoring;
    const { width, height } = this.editorView.getViewport();
    this.editorView.setViewport(
      Math.max(0, Math.min(this._maxOffset("x"), x)),
      Math.max(0, Math.min(this._maxOffset("y"), y)),
      width,
      height,
      false,
    );
    this.requestRender();
  }

  protected onResize(width: number, height: number): void {
    super.onResize(width, height);
    this._applyRestore();
  }

  private _maxOffset(axis: ScrollAxis): number {
    const { width, height } = this.editorView.getViewport();
    return axis === "y"
      ? Math.max(0, this.editorView.getTotalVirtualLineCount() - height)
      : Math.max(0, this.editorView.getLogicalLineInfo().lineWidthColsMax - width);
  }

  private _scrollAxisTo(axis: ScrollAxis, offset: number): void {
    this.holdViewport();
    const { offsetX, offsetY, width, height } = this.editorView.getViewport();
    const target = Math.max(0, Math.min(this._maxOffset(axis), offset));
    if (target === (axis === "y" ? offsetY : offsetX)) return;
    this.editorView.setViewport(axis === "x" ? target : offsetX, axis === "y" ? target : offsetY, width, height, false);
    this.requestRender();
  }

  private _applyHold(): void {
    // Never replace a real selection. A press on a track or arrow clears it anyway.
    if (this.hasSelection()) return;
    // Local, so that `followCursor` is reset too: a Shift+arrow selection leaves it on.
    this.editorView.setLocalSelection(0, 0, 0, 0, undefined, undefined, false, false);
  }

  /** End the hold, so the view follows the caret again. */
  releaseViewport(): void {
    if (!this._viewportHeld) return;
    this._viewportHeld = false;
    this._restoring = null;
    if (!this.hasSelection()) this.editorView.resetLocalSelection();
    this.requestRender();
  }

  handleKeyPress(key: KeyEvent): boolean {
    const handled = super.handleKeyPress(key);
    if (handled) this.releaseViewport();
    return handled;
  }

  handlePaste(event: PasteEvent): void {
    super.handlePaste(event);
    this.releaseViewport();
  }

  onSelectionChanged(selection: Selection | null): boolean {
    // A new selection takes over from the hold. A cleared one (the renderer
    // clears it after a press on the track) must not take the hold with it.
    if (selection?.isActive) {
      this._viewportHeld = false;
      this._restoring = null;
    }
    const result = super.onSelectionChanged(selection);
    if (this._viewportHeld) this._applyHold();
    return result;
  }

  protected handleScroll(event: MouseEvent): void {
    if (!event.scroll) return;
    this.holdViewport();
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

  protected onUpdate(deltaTime: number): void {
    super.onUpdate(deltaTime);
    this._syncCaretVisibility();
  }

  private _syncCaretVisibility(): void {
    const { offsetX, offsetY, width, height } = this.editorView.getViewport();
    const { row, col } = this.logicalCursor;
    const visible =
      row >= offsetY && row < offsetY + height &&
      col >= offsetX && col < offsetX + width;
    if (this.showCursor !== visible) {
      this.showCursor = visible;
    }
  }
}

extend({ "independent-scroll-editor": IndependentScrollEditor });
