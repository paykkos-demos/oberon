import { TextareaRenderable, type KeyEvent, type PasteEvent, type Viewport } from "@opentui/core";
import { reportEdit, type HistoryElement } from "../shared/report-edit";
import { pasteLine } from "../shared/text-clipboard";
import type { HistoryStep } from "../shared/undo-history";

type ScrollAxis = "x" | "y";

export abstract class HeldViewportEditor extends TextareaRenderable implements HistoryElement {
  onEdit: HistoryElement["onEdit"] = null;
  onHistoryStep: HistoryElement["onHistoryStep"] = null;
  readonly copiesLines = true;
  protected _viewportHeld = false;
  protected _restoring: { x: number; y: number } | null = null;
  protected _lastDrawn: Viewport | null = null;

  protected _holdViewport(): void {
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
    this._scrollTo(this._restoring);
  }

  protected _scrollTo({ x, y }: { x: number; y: number }): void {
    this._moveViewport(
      Math.max(0, Math.min(this._maxOffset("x"), x)),
      Math.max(0, Math.min(this._maxOffset("y"), y)),
    );
  }

  protected _putOffsetsBack(): void {
    const drawn = this._lastDrawn;
    const target = this._restoring ?? (drawn && { x: drawn.offsetX, y: drawn.offsetY });
    if (!target || !(this._viewportHeld || this.hasSelection())) return;
    this._viewportHeld = true;
    this._applyHold();
    this._scrollTo(target);
  }

  protected onResize(width: number, height: number): void {
    super.onResize(width, height);
    this._putOffsetsBack();
  }

  protected _moveViewport(offsetX: number, offsetY: number): void {
    const { width, height } = this.editorView.getViewport();
    this.editorView.setViewport(offsetX, offsetY, width, height, false);
    this.requestRender();
  }

  protected _maxOffset(axis: ScrollAxis): number {
    const { width, height } = this.editorView.getViewport();
    return axis === "y"
      ? Math.max(0, this.editorView.getTotalVirtualLineCount() - height)
      : Math.max(0, this.contentWidth() - width);
  }

  /** The width of the longest line. Wrapped lines always fit. */
  contentWidth(): number {
    return this._wrapMode === "none" ? this.editorView.getLogicalLineInfo().lineWidthColsMax : 0;
  }

  protected _applyHold(): void {
    const selection = this.getSelection();
    if (selection && this._ctx.getSelection()?.isDragging) return;
    this.editorView.setLocalSelection(0, 0, 0, 0, undefined, undefined, false, false);
    if (selection) {
      this.editorView.setSelection(selection.start, selection.end, this._selectionBg, this._selectionFg);
    }
  }

  /** Selects the same text again after an edit moved it. Unlike after `setSelection`, Shift and the arrow keys go on with it. */
  keepSelection(start: number, end: number): void {
    this.editorView.setSelection(start, end, this._selectionBg, this._selectionFg);
    this.requestRender();
  }

  releaseViewport(): void {
    this._lastDrawn = null;
    if (!this._viewportHeld) return;
    this._viewportHeld = false;
    this._restoring = null;
    if (!this.hasSelection()) this.editorView.resetLocalSelection();
    this.requestRender();
  }

  private _step(step: HistoryStep, own: () => boolean): boolean {
    if (!this.onHistoryStep) return own();
    this.onHistoryStep(step);
    return true;
  }

  undo(): boolean {
    return this._step("undo", () => super.undo());
  }

  redo(): boolean {
    return this._step("redo", () => super.redo());
  }

  protected runKey(key: KeyEvent): boolean {
    return super.handleKeyPress(key);
  }

  handleKeyPress(key: KeyEvent): boolean {
    const handled = reportEdit(this, () => this.runKey(key));
    if (handled) this.releaseViewport();
    return handled;
  }

  handlePaste(event: PasteEvent): void {
    this.edit(() => {
      if (!pasteLine(this, event)) super.handlePaste(event);
    });
  }

  edit(change: () => void): void {
    reportEdit(this, change);
    this.releaseViewport();
  }
}
