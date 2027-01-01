import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { MouseEvent, SyntaxStyle } from "@opentui/core";
import { findTags } from "../highlighting/find-tags";
import type { TagName } from "../highlighting/tags";
import { useLatest } from "../shared/use-latest";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import { bracketFinder, bracketPairAtCaret, tagPairAt, type PairPart } from "./matching-pairs";
import { offsetOf } from "../language/text-offsets";
import { caretPosition, spanOf, textPositionAt } from "./text-positions";
import type { PaintedText } from "./use-highlighting";

const PAIR_REF = 2;
/** Above the syntax colors and below links, so a name with a definition is still underlined. */
const PAIR_PRIORITY = 1;

interface MatchingPairsOptions {
  textareaRef: RefObject<IndependentScrollEditor | null>;
  syntaxStyle: SyntaxStyle;
  path: string | null;
  filetype: string;
  focused: boolean;
  painted: PaintedText | null;
}

/** Highlights the tag name or bracket under the pointer and the one at the caret, each together with its partner. */
export function useMatchingPairs(options: MatchingPairsOptions) {
  const { textareaRef, syntaxStyle, path, filetype, focused, painted } = options;
  const latest = useLatest(options);
  const hoveredRef = useRef<number | null>(null);
  const shownRef = useRef<{ text: string; parts: PairPart[] }>({ text: "", parts: [] });
  const foundRef = useRef<{ text: string; filetype: string; tags: TagName[] } | null>(null);
  const isEmpty = path === null;

  const show = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const text = textarea.plainText;
    const { path: currentPath, filetype: language, focused: hasCaret, painted: brackets } = latest.current;
    if (foundRef.current?.text !== text || foundRef.current.filetype !== language) {
      foundRef.current = { text, filetype: language, tags: findTags(text, language) };
    }
    const { tags } = foundRef.current;
    const findBracket = bracketFinder(brackets, text, currentPath);
    const pairs: PairPart[] = [];
    const hovered = hoveredRef.current;
    if (hovered !== null) pairs.push(...tagPairAt(tags, hovered, false), ...findBracket(hovered));
    if (hasCaret && (tags.length > 0 || brackets)) {
      const caret = offsetOf(text, caretPosition(textarea, text));
      // The caret is between two characters, so it also touches what ends there.
      pairs.push(...tagPairAt(tags, caret, true), ...bracketPairAtCaret(findBracket, caret));
    }

    const next = [...new Map(pairs.map((part) => [part.start, part])).values()];
    const shown = shownRef.current;
    const isShown = next.length === shown.parts.length && next.every(({ start }, i) => start === shown.parts[i].start);
    if (isShown && (next.length === 0 || text === shown.text)) return;
    shownRef.current = { text, parts: next };
    textarea.removeHighlightsByRef(PAIR_REF);
    const styleId = syntaxStyle.getStyleId("tag.hover");
    for (const { start, end } of next) {
      if (styleId === null) break;
      const { line, ...columns } = spanOf(textarea, text, start, end);
      textarea.addHighlight(line, { ...columns, styleId, priority: PAIR_PRIORITY, hlRef: PAIR_REF });
    }
    textarea.requestRender();
  }, [textareaRef, syntaxStyle, latest]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (isEmpty || !textarea) return;
    const { onContentChange, onCursorChange } = textarea;
    textarea.onContentChange = (event) => {
      onContentChange?.(event);
      hoveredRef.current = null;
      show();
    };
    textarea.onCursorChange = (event) => {
      onCursorChange?.(event);
      show();
    };
  }, [isEmpty, show, textareaRef]);

  // Another tab has another text, and without focus there is no caret. The brackets are known once the text is painted.
  useEffect(show, [show, path, filetype, focused, painted]);

  return (event: MouseEvent) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const isPointing = event.type === "move" || event.type === "over" || event.type === "down" || event.type === "up";
    const position = isPointing ? textPositionAt(textarea, event.x, event.y) : null;
    hoveredRef.current = position && offsetOf(textarea.plainText, position);
    show();
  };
}
