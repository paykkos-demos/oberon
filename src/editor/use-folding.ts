import { useCallback, useEffect, useMemo, useRef, type RefObject } from "react";
import type { MouseEvent, Renderable } from "@opentui/core";
import type { Fold } from "../highlighting/find-folds";
import { setPointer } from "../shared/mouse-pointer";
import { useLatest } from "../shared/use-latest";
import { isOnFoldMark } from "./fold-drawing";
import { blockAtCaret, foldMarks, toggleFold } from "./fold-marks";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import type { PaintedText } from "./use-highlighting";

interface FoldingOptions {
  textareaRef: RefObject<IndependentScrollEditor | null>;
  loadedPathRef: RefObject<string | null>;
  path: string | null;
  content: string;
  painted: PaintedText | null;
  folded: Record<string, readonly Fold[]>;
  onFolds: (path: string, folds: readonly Fold[]) => void;
}

const NONE: readonly Fold[] = [];

/** The line of a folded block whose mark behind the text is at this place of the screen. */
function markAt(textarea: IndependentScrollEditor | null, x: number, y: number): number | null {
  if (!textarea || textarea.folds.length === 0 || x < textarea.x) return null;
  const { offsetX, offsetY } = textarea.editorView.getViewport();
  const line = textarea.lineAt(y - textarea.y + offsetY);
  const isFolded = textarea.folds.some(({ start }) => start === line);
  return isFolded && isOnFoldMark(textarea, line, x - textarea.x + offsetX) ? line : null;
}

/** Folds and opens blocks with the marks beside the line numbers, the marks behind folded lines, and the keys. */
export function useFolding(options: FoldingOptions) {
  const { textareaRef, loadedPathRef, path, content, painted, folded } = options;
  const isEmpty = path === null;
  const folds = (path !== null && folded[path]) || NONE;
  const blocks = painted?.path === path ? painted : null;
  const marks = useMemo(() => foldMarks(blocks, content, folds), [blocks, content, folds]);
  const latest = useLatest({ marks, onFolds: options.onFolds });
  const pressedRef = useRef<number | null>(null);

  const toggle = useCallback((line: number) => {
    const textarea = textareaRef.current;
    const mark = latest.current.marks.get(line);
    if (textarea && mark) textarea.changeFolds(toggleFold(textarea.folds, mark), line);
  }, [latest, textareaRef]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.onFolds = (next) => {
      if (loadedPathRef.current !== null) latest.current.onFolds(loadedPathRef.current, next);
    };
    textarea.onFoldKey = (command) => {
      const line = blockAtCaret(latest.current.marks, textarea.logicalCursor.row, command);
      if (line !== null) toggle(line);
    };
  }, [isEmpty, latest, loadedPathRef, textareaRef, toggle]);

  const pointer = useCallback((element: Renderable | null) => {
    setPointer(element, ({ x, y }) => (markAt(textareaRef.current, x, y) === null ? "text" : "pointer"));
  }, [textareaRef]);

  const onMouse = ({ type, button, x, y }: MouseEvent) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const line = type === "out" ? null : markAt(textarea, x, y);
    textarea.hoveredMark = line;
    if (type === "down") pressedRef.current = button === 0 ? line : null;
    if (type !== "up") return;
    if (line !== null && line === pressedRef.current) toggle(line);
    pressedRef.current = null;
  };

  return { marks, toggle, pointer, onMouse };
}
