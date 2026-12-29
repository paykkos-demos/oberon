import { useCallback, useEffect, useRef, type RefObject } from "react";
import { SyntaxStyle } from "@opentui/core";
import { useRenderer } from "@opentui/react";
import { createHighlighter, type Highlighter } from "ts-syntax-highlighter";
import { syntaxStyles } from "../highlighting/syntax-styles";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import { paintHighlights, repaintLines, type PaintedLine } from "./highlight-painter";
import { useLatest } from "../shared/use-latest";

const DEBOUNCE_MS = 150;

interface HighlightingOptions {
  textareaRef: RefObject<IndependentScrollEditor | null>;
  loadedPathRef: RefObject<string | null>;
  filetype: string;
  isEmpty: boolean;
  onContent: (content: string) => void;
}

export function useHighlighting({ textareaRef, loadedPathRef, filetype, isEmpty, onContent }: HighlightingOptions) {
  const renderer = useRenderer();
  const syntaxStyleRef = useRef<SyntaxStyle | null>(null);
  if (syntaxStyleRef.current === null) {
    syntaxStyleRef.current = SyntaxStyle.fromStyles(syntaxStyles, renderer.nativeScene);
  }
  const syntaxStyle = syntaxStyleRef.current;

  const highlighterRef = useRef<Highlighter | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cacheRef = useRef<Record<string, { content: string; lines: PaintedLine[] }>>({});
  const filetypeRef = useLatest(filetype);
  const onContentRef = useLatest(onContent);

  const paint = useCallback(() => {
    const textarea = textareaRef.current;
    const highlighter = highlighterRef.current;
    if (!textarea || !highlighter) return;
    const content = textarea.plainText;
    const lines = paintHighlights(textarea, highlighter, filetypeRef.current, (name) => syntaxStyle.getStyleId(name));
    const path = loadedPathRef.current;
    if (path !== null) cacheRef.current[path] = { content, lines };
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
    createHighlighter({ cache: false }).then(
      (highlighter) => {
        highlighterRef.current = highlighter;
        if (!cancelled) paint();
      },
      () => {
        highlighterRef.current = null;
      },
    );

    const existing = textarea.onContentChange;
    textarea.onContentChange = (event) => {
      existing?.(event);
      onContentRef.current(textarea.plainText);
      schedulePaint();
    };

    return () => {
      cancelled = true;
      cancelPaint();
    };
  }, [isEmpty, paint, schedulePaint, cancelPaint, syntaxStyle, textareaRef, onContentRef]);

  useEffect(() => () => syntaxStyle.destroy(), [syntaxStyle]);

  const paintFromCache = useCallback((path: string, content: string) => {
    const cached = cacheRef.current[path];
    if (textareaRef.current && cached?.content === content) repaintLines(textareaRef.current, cached.lines);
  }, [textareaRef]);

  return { syntaxStyle, paintFromCache };
}
