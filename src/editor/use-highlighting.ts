import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { SyntaxStyle } from "@opentui/core";
import { useRenderer } from "@opentui/react";
import { loadedHighlighter, loadHighlighter } from "../highlighting/colored-text";
import type { BracketPairs } from "../highlighting/find-brackets";
import type { Fold } from "../highlighting/find-folds";
import { syntaxStyles } from "../highlighting/syntax-styles";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import { paintHighlights, repaintLines, type PaintedLine } from "./highlight-painter";
import { useLatest } from "../shared/use-latest";

const DEBOUNCE_MS = 150;

/** The brackets and blocks of a text as it was when it was last painted. */
export interface PaintedText {
  path: string;
  content: string;
  brackets: BracketPairs;
  folds: Fold[];
}

interface HighlightingOptions {
  textareaRef: RefObject<IndependentScrollEditor | null>;
  loadedPathRef: RefObject<string | null>;
  filetype: string;
  isEmpty: boolean;
}

export function useHighlighting({ textareaRef, loadedPathRef, filetype, isEmpty }: HighlightingOptions) {
  const renderer = useRenderer();
  const syntaxStyleRef = useRef<SyntaxStyle | null>(null);
  if (syntaxStyleRef.current === null) {
    syntaxStyleRef.current = SyntaxStyle.fromStyles(syntaxStyles, renderer.nativeScene);
  }
  const syntaxStyle = syntaxStyleRef.current;

  /** The text that was painted last. */
  const paintedRef = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cacheRef = useRef<Record<string, PaintedText & { lines: PaintedLine[] }>>({});
  const [painted, setPainted] = useState<PaintedText | null>(null);
  const filetypeRef = useLatest(filetype);

  const paint = useCallback(() => {
    const textarea = textareaRef.current;
    const highlighter = loadedHighlighter();
    if (!textarea || !highlighter) return;
    const content = textarea.plainText;
    const result = paintHighlights(textarea, highlighter, filetypeRef.current, (name) => syntaxStyle.getStyleId(name));
    paintedRef.current = content;
    const path = loadedPathRef.current;
    if (path === null) return;
    cacheRef.current[path] = { path, content, ...result };
    setPainted(cacheRef.current[path]);
  }, [syntaxStyle, textareaRef, loadedPathRef, filetypeRef]);

  const cancelPaint = useCallback(() => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const schedulePaint = useCallback(() => {
    cancelPaint();
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      paint();
    }, DEBOUNCE_MS);
  }, [cancelPaint, paint]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    textarea.editBuffer.setSyntaxStyle(syntaxStyle);

    let cancelled = false;
    void loadHighlighter().then(() => {
      if (!cancelled && paintedRef.current === null) paint();
    });

    const existing = textarea.onContentChange;
    textarea.onContentChange = (event) => {
      existing?.(event);
      // Loading a tab is reported too, but later, when its text already has its colors.
      if (timerRef.current !== null || textarea.plainText !== paintedRef.current) schedulePaint();
    };

    return () => {
      cancelled = true;
      cancelPaint();
    };
  }, [isEmpty, paint, schedulePaint, cancelPaint, syntaxStyle, textareaRef]);

  // A renamed file can have another language, without any change of its text.
  useEffect(schedulePaint, [filetype, schedulePaint]);

  // Already without a file, so that the first one opens in its colors.
  useEffect(() => void loadHighlighter(), []);

  useEffect(() => () => syntaxStyle.destroy(), [syntaxStyle]);

  /** Colors the text of a tab that was just loaded, before it is drawn for the first time. */
  const paintLoaded = useCallback((path: string, content: string) => {
    cancelPaint();
    const cached = cacheRef.current[path];
    if (!textareaRef.current || cached?.content !== content) return paint();
    repaintLines(textareaRef.current, cached.lines);
    paintedRef.current = content;
    setPainted(cached);
  }, [cancelPaint, paint, textareaRef]);

  return { syntaxStyle, painted, paintLoaded };
}
