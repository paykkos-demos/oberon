import {
  TextareaRenderable,
  type KeyEvent,
  type MouseEvent,
  type PasteEvent,
  type Selection,
} from "@opentui/core";
import { extend } from "@opentui/react";
import { scrollOnce, wheelDirection } from "./wheel";

export type ScrollAxis = "x" | "y";

export class IndependentScrollEditor extends TextareaRenderable {
  selectionLocked = false;
  private _viewportHeld = false;
  private _restoring: { x: number; y: number } | null = null;

  private _holdViewport(): void {
    this._viewportHeld = true;
    this._restoring = null;
    this._applyHold();
  }

  scrollAxisTo(axis: ScrollAxis, offset: number): void {
    const { offsetX, offsetY } = this.editorView.getViewport();
    const target = Math.max(0, Math.min(this._maxOffset(axis), offset));
    if (target === (axis === "y" ? offsetY : offsetX)) return;
    this._holdViewport();
    this._moveViewport(axis === "x" ? target : offsetX, axis === "y" ? target : offsetY);
  }

  restoreScroll(x: number, y: number): void {
    this._holdViewport();
    this._restoring = { x, y };
    this._applyRestore();
  }

  private _applyRestore(): void {
    if (!this._restoring) return;
    const { x, y } = this._restoring;
    this._moveViewport(
      Math.max(0, Math.min(this._maxOffset("x"), x)),
      Math.max(0, Math.min(this._maxOffset("y"), y)),
    );
  }

  protected onResize(width: number, height: number): void {
    super.onResize(width, height);
    this._applyRestore();
  }

  private _moveViewport(offsetX: number, offsetY: number): void {
    const { width, height } = this.editorView.getViewport();
    this.editorView.setViewport(offsetX, offsetY, width, height, false);
    this.requestRender();
  }

  private _maxOffset(axis: ScrollAxis): number {
    const { width, height } = this.editorView.getViewport();
    return axis === "y"
      ? Math.max(0, this.editorView.getTotalVirtualLineCount() - height)
      : Math.max(0, this.editorView.getLogicalLineInfo().lineWidthColsMax - width);
  }

  private _applyHold(): void {
    const selection = this.getSelection();
    if (selection && this._ctx.getSelection()?.isDragging) return;
    this.editorView.setLocalSelection(0, 0, 0, 0, undefined, undefined, false, false);
    if (selection) {
      this.editorView.setSelection(selection.start, selection.end, this._selectionBg, this._selectionFg);
    }
  }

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
    if (this.selectionLocked) return this.hasSelection();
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
