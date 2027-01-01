import type { EditorView } from "@opentui/core";
import type { HiddenLines } from "./hidden-lines";

/** Past the end of every line. */
const LINE_END = 1_000_000;

export interface FoldedView {
  /** Without folded blocks, this is null and the view works as usual. */
  hidden: HiddenLines | null;
  /** Makes the view place the caret in the right row when it is drawn. */
  aimAtCaret: () => void;
}

/**
 * Lets a view of OpenTUI count in the rows that are left between folded blocks. Everything that works with the view, in
 * OpenTUI and in Oberon, then needs to know nothing about them. Only real lines have to be converted.
 *
 * OpenTUI's own view does not know folded blocks. So the first row is kept here, and the view never follows the caret
 * itself, which an empty selection prevents.
 */
export function foldView(view: EditorView): FoldedView {
  let hidden: HiddenLines | null = null;
  let top = 0;
  const own = {
    getViewport: view.getViewport.bind(view),
    setViewport: view.setViewport.bind(view),
    countLines: view.getTotalVirtualLineCount.bind(view),
    getVisualCursor: view.getVisualCursor.bind(view),
    moveUp: view.moveUpVisual.bind(view),
    moveDown: view.moveDownVisual.bind(view),
    select: view.setLocalSelection.bind(view),
    updateSelection: view.updateLocalSelection.bind(view),
    resetSelection: view.resetLocalSelection.bind(view),
  };

  const showFrom = (line: number, x?: number) => {
    const { offsetX, width, height } = own.getViewport();
    own.setViewport(x ?? offsetX, line, width, height, false);
  };
  const hold = () => own.select(0, 0, 0, 0, undefined, undefined, false, false);

  view.getViewport = () => (hidden ? { ...own.getViewport(), offsetY: top } : own.getViewport());
  view.setViewport = (x, y, width, height, moveCursor) => {
    if (!hidden) return own.setViewport(x, y, width, height, moveCursor);
    top = Math.max(0, y);
    own.setViewport(x, own.getViewport().offsetY, width, height, false);
  };
  view.getTotalVirtualLineCount = () => hidden?.countRows(own.countLines()) ?? own.countLines();
  view.getVisualCursor = () => {
    const cursor = own.getVisualCursor();
    if (!hidden) return cursor;
    const { row, col } = view.getCursor();
    return { ...cursor, visualRow: hidden.rowOf(row) - top, visualCol: col - own.getViewport().offsetX };
  };

  /** Goes on until the caret has left the folded block, or stays if the text ends in it. */
  const moveCaret = (move: () => void) => {
    if (!hidden) return move();
    const { offset } = own.getVisualCursor();
    let line: number;
    do {
      line = view.getCursor().row;
      move();
    } while (view.getCursor().row !== line && hidden.isHidden(view.getCursor().row));
    if (hidden.isHidden(view.getCursor().row)) view.setCursorByOffset(offset);
  };
  view.moveUpVisual = () => moveCaret(own.moveUp);
  view.moveDownVisual = () => moveCaret(own.moveDown);

  /** A cell of the screen, for a view that starts at the first line of the text. */
  const cellAt = (x: number, y: number): [number, number] => {
    const row = top + y;
    const rows = view.getTotalVirtualLineCount();
    if (!hidden || row < 0) return [0, 0];
    return row < rows ? [x, hidden.lineAt(row)] : [LINE_END, hidden.lineAt(rows - 1)];
  };
  const selectWith =
    (select: typeof own.select): typeof own.select =>
    (anchorX, anchorY, focusX, focusY, bg, fg, updateCursor, followCursor, behavior) => {
      if (!hidden) return select(anchorX, anchorY, focusX, focusY, bg, fg, updateCursor, followCursor, behavior);
      const anchor = cellAt(anchorX, anchorY);
      const focus = cellAt(focusX, focusY);
      showFrom(0);
      return select(...anchor, ...focus, bg, fg, updateCursor, false, behavior);
    };
  view.setLocalSelection = selectWith(own.select);
  view.updateLocalSelection = selectWith(own.updateSelection);
  view.resetLocalSelection = () => {
    own.resetSelection();
    if (hidden) hold();
  };

  return {
    get hidden() {
      return hidden;
    },
    set hidden(next: HiddenLines | null) {
      const { offsetY } = view.getViewport();
      hidden = next;
      if (next) top = offsetY;
      else showFrom(offsetY);
      if (next && !view.hasSelection()) hold();
    },
    aimAtCaret: () => {
      if (!hidden) return;
      const { row } = view.getCursor();
      showFrom(Math.max(0, row - (hidden.rowOf(row) - top)));
    },
  };
}
