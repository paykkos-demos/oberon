import type { KeyEvent, MouseEvent, Selection } from "@opentui/core";
import { extend } from "@opentui/react";
import { FoldingEditor } from "./FoldingEditor";
import { SidewaysDrag } from "./sideways-drag";
import { scrollOnce, wheelDirection } from "./wheel";

export class IndependentScrollEditor extends FoldingEditor {
  selectionLocked = false;
  /** Gets every key before the text does. It keeps the key by returning true. */
  onKeyBefore: ((key: KeyEvent) => boolean) | null = null;
  /** Called after a key that the text has used. */
  onKeyAfter: (() => void) | null = null;
  /** Gets the keys that `onKeyBefore` has left, in the same way. Without it, Tab does nothing. */
  onIndentKey: ((key: KeyEvent) => boolean) | null = null;
  private readonly _sidewaysDrag = new SidewaysDrag();

  handleKeyPress(key: KeyEvent): boolean {
    if (this.onKeyBefore?.(key) || this.onIndentKey?.(key)) return true;
    const handled = super.handleKeyPress(key);
    if (handled) this.onKeyAfter?.();
    return handled;
  }

  onSelectionChanged(selection: Selection | null): boolean {
    if (this.selectionLocked) return this.hasSelection();
    if (selection?.isActive) {
      this._viewportHeld = false;
      this._restoring = null;
    } else if (this.hasSelection()) {
      this._viewportHeld = true;
    }
    const result = super.onSelectionChanged(selection);
    if (this._viewportHeld) this._applyHold();
    const pointer = this.lastLocalSelection;
    if (selection?.isDragging && !selection.isStart && pointer) this._sidewaysDrag.aim(pointer.focusX, this.width);
    else this._sidewaysDrag.stop();
    if (this._sidewaysDrag.active) this.requestRender();
    return result;
  }

  private _followSidewaysDrag(deltaTime: number): void {
    const drag = this.lastLocalSelection;
    if (!this._sidewaysDrag.active) return;
    if (!drag || !this._ctx.getSelection()?.isDragging) return this._sidewaysDrag.stop();
    const { offsetX, offsetY } = this.editorView.getViewport();
    const target = Math.max(0, Math.min(this._maxOffset("x"), offsetX + this._sidewaysDrag.step(deltaTime)));
    if (target !== offsetX) {
      this._moveViewport(target, offsetY);
      this.editorView.updateLocalSelection(
        drag.anchorX, drag.anchorY, drag.focusX, drag.focusY,
        this._selectionBg, this._selectionFg, true, false, drag.behavior,
      );
    }
    this.requestRender();
  }

  protected handleScroll(event: MouseEvent): void {
    if (!event.scroll) return;
    this._holdViewport();
    const { delta } = event.scroll;
    const { offsetX, offsetY } = this.editorView.getViewport();

    switch (wheelDirection(event)) {
      case "up":
        this._moveViewport(offsetX, Math.max(0, offsetY - delta));
        break;
      case "down":
        this._moveViewport(offsetX, Math.min(offsetY + delta, this._maxOffset("y")));
        break;
      case "left":
        if (this._wrapMode === "none") this._moveViewport(Math.max(0, offsetX - delta), offsetY);
        break;
      case "right":
        if (this._wrapMode === "none") {
          this._moveViewport(Math.min(offsetX + delta, Math.max(offsetX, this._maxOffset("x"))), offsetY);
        }
        break;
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
    const { width, height } = this.editorView.getViewport();
    if (width !== this._lastDrawn?.width || height !== this._lastDrawn.height) this._putOffsetsBack();
    this._followSidewaysDrag(deltaTime);
    this._syncCaretVisibility();
    this._lastDrawn = this.editorView.getViewport();
    this._aimAtCaret();
  }

  /** With wrapped lines, the row on screen is not the row in the text. It is also 0 for a caret above the view. */
  private _isWrappedCaretVisible(height: number): boolean {
    const { offset, visualRow } = this.visualCursor;
    return visualRow < height && offset >= (this.editorView.getLineInfo().lineStartCols[0] ?? 0);
  }

  private _syncCaretVisibility(): void {
    const { offsetX, offsetY, width, height } = this.editorView.getViewport();
    const { row: line, col } = this.logicalCursor;
    const row = this.rowOf(line);
    const visible =
      this._wrapMode === "none"
        ? row >= offsetY && row < offsetY + height && col >= offsetX && col < offsetX + width
        : this._isWrappedCaretVisible(height);
    if (this.showCursor !== visible) {
      this.showCursor = visible;
    }
  }
}

extend({ "independent-scroll-editor": IndependentScrollEditor });
