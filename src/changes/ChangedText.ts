import type { KeyEvent, OptimizedBuffer } from "@opentui/core";
import { extend } from "@opentui/react";
import { IndependentScrollEditor } from "../editor/IndependentScrollEditor";
import { LINE_COLORS } from "./line-colors";
import type { DiffLine } from "./file-diff";

/** A text that can be selected and copied, but not changed. The lines that were added or removed have their own background. */
export class ChangedText extends IndependentScrollEditor {
  readonly isReadOnly = true;
  lines: readonly DiffLine[] = [];
  private _isRefused = false;

  /** A key that would change the text does nothing, so it must not move the view to the caret either. */
  protected runKey(key: KeyEvent): boolean {
    this._isRefused = false;
    return super.runKey(key) && !this._isRefused;
  }

  private _refuse(): boolean {
    this._isRefused = true;
    return false;
  }

  insertText(): void {
    this._refuse();
  }
  insertChar(): void {
    this._refuse();
  }
  newLine(): boolean {
    return this._refuse();
  }
  deleteSelection(): boolean {
    return this._refuse();
  }
  deleteChar(): boolean {
    return this._refuse();
  }
  deleteCharBackward(): boolean {
    return this._refuse();
  }
  deleteLine(): boolean {
    return this._refuse();
  }
  deleteToLineEnd(): boolean {
    return this._refuse();
  }
  deleteToLineStart(): boolean {
    return this._refuse();
  }
  deleteWordForward(): boolean {
    return this._refuse();
  }
  deleteWordBackward(): boolean {
    return this._refuse();
  }
  undo(): boolean {
    return this._refuse();
  }
  redo(): boolean {
    return this._refuse();
  }
  handlePaste(): void {}
  edit(): void {}

  protected renderSelf(buffer: OptimizedBuffer): void {
    const { offsetY, width, height } = this.editorView.getViewport();
    for (let row = 0; row < height; row++) {
      const color = LINE_COLORS[this.lines[offsetY + row]?.kind ?? "same"];
      if (color) buffer.fillRect(Math.trunc(this._screenX), Math.trunc(this._screenY) + row, width, 1, color);
    }
    super.renderSelf(buffer);
  }
}

extend({ "changed-text": ChangedText });
