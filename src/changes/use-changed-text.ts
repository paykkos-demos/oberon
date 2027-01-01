import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { SyntaxStyle } from "@opentui/core";
import { useRenderer } from "@opentui/react";
import { loadedHighlighter, loadHighlighter } from "../highlighting/colored-text";
import { syntaxStyles } from "../highlighting/syntax-styles";
import { useLatest } from "../shared/use-latest";
import type { ChangedText } from "./ChangedText";
import type { ChangeViewProps } from "./ChangeView";
import { changeStarts, movedRow, type DiffLine } from "./file-diff";
import { paintDiff } from "./paint-diff";

/** The lines that stay visible above a change. */
const LINES_ABOVE = 3;

/** Puts the changes into the text element, keeps the place in them, and goes from one change to the next. */
export function useChangedText(props: ChangeViewProps) {
  const { diff, filetype } = props;
  const renderer = useRenderer();
  const styleRef = useRef<SyntaxStyle | null>(null);
  styleRef.current ??= SyntaxStyle.fromStyles(syntaxStyles, renderer.nativeScene);
  const syntaxStyle = styleRef.current;
  const textRef = useRef<ChangedText | null>(null);
  const shownRef = useRef<readonly DiffLine[] | null>(null);
  const latest = useLatest(props);

  const showRow = useCallback((row: number) => {
    textRef.current?.setCursor(row, 0);
    textRef.current?.restoreScroll(0, Math.max(0, row - LINES_ABOVE));
  }, []);

  // Before the frame is drawn, so that it never shows the text without its colors or in another place.
  useLayoutEffect(() => {
    const element = textRef.current;
    const last = shownRef.current;
    shownRef.current = element ? diff.lines : null;
    if (!element) return;
    const { lines } = diff;
    const { offsetX, offsetY } = element.editorView.getViewport();
    const { row, col } = element.logicalCursor;
    element.editBuffer.setSyntaxStyle(syntaxStyle);
    element.editBuffer.setText(lines.map(({ text }) => text).join("\n"));
    element.lines = lines;

    const { caret, scroll } = latest.current;
    if (last) {
      element.setCursor(Math.min(movedRow(last, lines, row), lines.length - 1), col);
      element.restoreScroll(offsetX, movedRow(last, lines, offsetY));
    } else if (caret && scroll) {
      element.setCursor(Math.min(caret.row, lines.length - 1), caret.col);
      element.restoreScroll(scroll.x, scroll.y);
    } else showRow(changeStarts(diff)[0] ?? 0);

    const paint = () => {
      const highlighter = loadedHighlighter();
      if (highlighter) paintDiff(element, lines, highlighter, filetype, (name) => syntaxStyle.getStyleId(name));
    };
    paint();
    if (loadedHighlighter()) return;
    let isCurrent = true;
    void loadHighlighter().then(() => {
      if (isCurrent) paint();
    });
    return () => {
      isCurrent = false;
    };
  }, [diff, filetype, latest, showRow, syntaxStyle]);

  // Not in `useEffect`, because the text element is already gone by then.
  useLayoutEffect(() => () => {
    const element = textRef.current;
    if (!element || !shownRef.current) return;
    const { offsetX, offsetY } = element.editorView.getViewport();
    const { row, col } = element.logicalCursor;
    latest.current.onScrollOffset({ x: offsetX, y: offsetY });
    latest.current.onCaret({ row, col });
  }, [latest]);

  useEffect(() => () => syntaxStyle.destroy(), [syntaxStyle]);

  /** Goes on from the caret, or from the visible lines if the caret is not among them, and starts again after the last change. */
  const goToChange = useCallback((direction: 1 | -1) => {
    const element = textRef.current;
    if (!element) return;
    const starts = changeStarts(latest.current.diff);
    const { offsetY, height } = element.editorView.getViewport();
    const { row } = element.logicalCursor;
    const isVisible = row >= offsetY && row < offsetY + height;
    const from = isVisible ? row : direction === 1 ? offsetY - 1 : offsetY + height;
    const next = direction === 1 ? (starts.find((start) => start > from) ?? starts[0]) : (starts.findLast((start) => start < from) ?? starts.at(-1));
    if (next !== undefined) showRow(next);
  }, [latest, showRow]);

  return { textRef, syntaxStyle, goToChange };
}
