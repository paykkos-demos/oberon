import type { KeyEvent, OptimizedBuffer } from "@opentui/core";
import type { Fold } from "../highlighting/find-folds";
import { FoldPainter } from "./fold-drawing";
import { foldCommandForKey, type FoldCommand } from "./fold-keys";
import { foldView } from "./folded-view";
import { HeldViewportEditor } from "./HeldViewportEditor";
import { HiddenLines } from "./hidden-lines";
import { moveFolds } from "./move-folds";

/** A text element that can hide the lines of folded blocks. The text itself never changes. */
export abstract class FoldingEditor extends HeldViewportEditor {
  /** Called when blocks were folded or opened, or moved because of an edit. */
  onFolds: ((folds: readonly Fold[]) => void) | null = null;
  onFoldKey: ((command: FoldCommand) => void) | null = null;
  private _folds: readonly Fold[] = [];
  /** The text that the line numbers in `_folds` belong to. */
  private _foldedText = "";
  private _hoveredMark: number | null = null;
  private _offsetBeforeMove = 0;
  private readonly _foldedView = foldView(this.editorView);
  private readonly _painter = new FoldPainter();

  get folds(): readonly Fold[] {
    return this._folds;
  }

  /** The line in a row of the whole text, without the folded ones. */
  lineAt(row: number): number {
    return this._foldedView.hidden?.lineAt(row) ?? row;
  }

  rowOf(line: number): number {
    return this._foldedView.hidden?.rowOf(line) ?? line;
  }

  /** The line whose mark for hidden lines is under the pointer. */
  set hoveredMark(line: number | null) {
    if (this._hoveredMark === line) return;
    this._hoveredMark = line;
    this.requestRender();
  }

  /** Folds these blocks and opens all others. The view stays where it is. */
  restoreFolds(folds: readonly Fold[]): void {
    this._folds = folds;
    this._foldedText = folds.length > 0 ? this.plainText : "";
    this._foldedView.hidden = folds.length > 0 ? new HiddenLines(folds) : null;
    this._hoveredMark = null;
    // Without folded blocks, OpenTUI follows the caret again.
    if (folds.length === 0 && !this._viewportHeld && !this.hasSelection()) this.editorView.resetLocalSelection();
    this.requestRender();
  }

  /** Like `restoreFolds`, but keeps a line in its place on the screen, and the caret out of hidden lines. */
  changeFolds(folds: readonly Fold[], line: number): void {
    const { offsetX, offsetY } = this.editorView.getViewport();
    const distance = this.rowOf(line) - offsetY;
    this.restoreFolds(folds);
    const { row } = this.logicalCursor;
    if (this._foldedView.hidden?.isHidden(row)) this._putCaretAtEnd(this._foldedView.hidden.visibleBefore(row));
    this._holdViewport();
    this._scrollTo({ x: offsetX, y: this.rowOf(line) - distance });
    this.onFolds?.(folds);
  }

  /** Opens all blocks that hide a line. */
  showLine(line: number): void {
    const folds = this._folds.filter(({ start, end }) => line <= start || line > end);
    if (folds.length === this._folds.length) return;
    this.restoreFolds(folds);
    this.onFolds?.(folds);
  }

  private _putCaretAtEnd(line: number): void {
    this.setCursor(line, this.editorView.getLogicalLineInfo().lineWidthCols[line] ?? 0);
  }

  /** After an edit, which can come from a key or from undo. */
  private _followEdit(): void {
    if (this._folds.length === 0) return;
    const text = this.plainText;
    if (text === this._foldedText) return;
    const folds = moveFolds(this._folds, this._foldedText, text);
    this.restoreFolds(folds);
    this.onFolds?.(folds);
  }

  /** The caret skips folded blocks, as if their lines did not exist. */
  private _leaveHiddenLines(from: number): void {
    const { hidden } = this._foldedView;
    const { row, offset } = this.logicalCursor;
    if (!hidden?.isHidden(row)) return;
    const header = hidden.visibleBefore(row);
    const next = hidden.lineAt(hidden.rowOf(row) + 1);
    if (offset > from && next < this.lineCount) this.editBuffer.setCursor(next, 0);
    else this.editBuffer.setCursor(header, this.editorView.getLogicalLineInfo().lineWidthCols[header] ?? 0);
  }

  /** OpenTUI follows the caret itself, but not with folded blocks. */
  private _showCaret(): void {
    if (this._folds.length === 0) return;
    const { offsetX, offsetY, width, height } = this.editorView.getViewport();
    const { row, col } = this.logicalCursor;
    const follow = (offset: number, size: number, at: number) => {
      const margin = Math.min(Math.floor((size - 1) / 2), Math.max(1, Math.floor(size * this.scrollMargin)));
      return Math.max(at - size + 1 + margin, Math.min(offset, at - margin));
    };
    const x = Math.max(0, follow(offsetX, width, col));
    const y = Math.max(0, Math.min(this._maxOffset("y"), follow(offsetY, height, this.rowOf(row))));
    if (x !== offsetX || y !== offsetY) this._moveViewport(x, y);
  }

  releaseViewport(): void {
    super.releaseViewport();
    if (this._folds.length === 0) return;
    this._followEdit();
    this.showLine(this.logicalCursor.row);
    this._showCaret();
  }

  handleKeyPress(key: KeyEvent): boolean {
    const command = this.onFoldKey && foldCommandForKey(key);
    if (command) {
      this.onFoldKey?.(command);
      return true;
    }
    return super.handleKeyPress(key);
  }

  protected runKey(key: KeyEvent): boolean {
    if (this._folds.length === 0) return super.runKey(key);
    const { offset } = this.logicalCursor;
    const handled = super.runKey(key);
    if (handled && !this.hasSelection() && this.plainText === this._foldedText) this._leaveHiddenLines(offset);
    return handled;
  }

  protected updateSelectionForMovement(shiftPressed: boolean, isBeforeMovement: boolean): void {
    if (this._folds.length > 0 && shiftPressed) {
      if (isBeforeMovement) this._offsetBeforeMove = this.logicalCursor.offset;
      else this._leaveHiddenLines(this._offsetBeforeMove);
      // OpenTUI finds the caret by its place on the screen.
      this._showCaret();
    }
    super.updateSelectionForMovement(shiftPressed, isBeforeMovement);
  }

  protected onResize(width: number, height: number): void {
    super.onResize(width, height);
    if (!this._viewportHeld && !this.hasSelection()) this._showCaret();
  }

  /** Has to run after everything else that changes the view before a frame. */
  protected _aimAtCaret(): void {
    this._foldedView.aimAtCaret();
  }

  protected renderSelf(buffer: OptimizedBuffer): void {
    const { hidden } = this._foldedView;
    if (!hidden) return super.renderSelf(buffer);
    this._painter.draw(buffer, Math.trunc(this._screenX), Math.trunc(this._screenY), {
      element: this,
      hidden,
      selectionColors: [this._selectionBg, this._selectionFg],
      hoveredLine: this._hoveredMark,
    });
  }

  protected destroyOwnedResources(): void {
    this._painter.destroy();
    super.destroyOwnedResources();
  }
}
