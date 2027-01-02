import { EditorView, RGBA, type OptimizedBuffer } from "@opentui/core";
import { palette } from "../shared/theme";
import type { HiddenLines } from "./hidden-lines";
import type { HeldViewportEditor } from "./HeldViewportEditor";

const MARK = " ⋯ ";
const colors = {
  mark: RGBA.fromHex(palette.muted),
  hovered: RGBA.fromHex(palette.highlight),
  hoveredSurface: RGBA.fromHex(palette.surfaceHover),
};

interface FoldDrawing {
  element: HeldViewportEditor;
  hidden: HiddenLines;
  selectionColors: [RGBA | undefined, RGBA | undefined];
  hoveredLine: number | null;
}

/** Draws a text without the lines of its folded blocks. */
export class FoldPainter {
  /** One view per piece of the text, because a view is only drawn once all of them have been placed. */
  private readonly _views: EditorView[] = [];

  draw(buffer: OptimizedBuffer, x: number, y: number, drawing: FoldDrawing): void {
    const { element, hidden, selectionColors, hoveredLine } = drawing;
    const { offsetX, offsetY, width, height } = element.editorView.getViewport();
    const selection = element.getSelection();
    const widths = lineWidths(element);
    let top = y;
    hidden.runs(offsetY, height, element.lineCount).forEach(({ line, count }, index) => {
      const view = (this._views[index] ??= EditorView.create(element.editBuffer, width, count));
      view.setWrapMode("none");
      if (selection) view.setSelection(selection.start, selection.end, ...selectionColors);
      // An empty selection, so that the view does not scroll to the caret.
      else view.setLocalSelection(0, 0, 0, 0, undefined, undefined, false, false);
      view.setViewport(offsetX, line, width, count, false);
      buffer.drawEditorView(view, x, top);
      top += count;
      const last = line + count - 1;
      const column = (widths[last] ?? 0) - offsetX;
      if (!hidden.isHidden(last + 1) || column < 0 || column >= width) return;
      const isHovered = hoveredLine === last;
      const text = MARK.slice(0, width - column);
      buffer.drawText(text, x + column, top - 1, isHovered ? colors.hovered : colors.mark, isHovered ? colors.hoveredSurface : undefined);
    });
  }

  destroy(): void {
    for (const view of this._views.splice(0)) view.destroy();
  }
}

const lineWidths = (element: HeldViewportEditor) => element.editorView.getLogicalLineInfo().lineWidthCols;

export function isOnFoldMark(element: HeldViewportEditor, line: number, column: number): boolean {
  const start = lineWidths(element)[line] ?? 0;
  return column >= start && column < start + MARK.length;
}
