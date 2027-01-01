import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { SyntaxStyle } from "@opentui/core";
import { useRenderer } from "@opentui/react";
import { createHighlighter, type Highlighter } from "ts-syntax-highlighter";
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

  const highlighterRef = useRef<Highlighter | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cacheRef = useRef<Record<string, PaintedText & { lines: PaintedLine[] }>>({});
  const [painted, setPainted] = useState<PaintedText | null>(null);
  const filetypeRef = useLatest(filetype);

  const paint = useCallback(() => {
    const textarea = textareaRef.current;
    const highlighter = highlighterRef.current;
    if (!textarea || !highlighter) return;
    const content = textarea.plainText;
    const result = paintHighlights(textarea, highlighter, filetypeRef.current, (name) => syntaxStyle.getStyleId(name));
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
      schedulePaint();
    };

    return () => {
      cancelled = true;
      cancelPaint();
    };
  }, [isEmpty, paint, schedulePaint, cancelPaint, syntaxStyle, textareaRef]);

  // A renamed file can have another language, without any change of its text.
  useEffect(schedulePaint, [filetype, schedulePaint]);

  useEffect(() => () => syntaxStyle.destroy(), [syntaxStyle]);

  const paintFromCache = useCallback((path: string, content: string) => {
    const cached = cacheRef.current[path];
    if (!textareaRef.current || cached?.content !== content) return;
    repaintLines(textareaRef.current, cached.lines);
    setPainted(cached);
  }, [textareaRef]);

  return { syntaxStyle, painted, paintFromCache };
}
