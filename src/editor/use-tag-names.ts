import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { MouseEvent, SyntaxStyle } from "@opentui/core";
import { findTags } from "../highlighting/find-tags";
import type { TagName } from "../highlighting/tags";
import { useLatest } from "../shared/use-latest";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import { caretPosition, offsetOf, spanOf, textPositionAt } from "./text-positions";

const TAG_NAME_REF = 2;
/** Above the syntax colors and below links, so a name with a definition is still underlined. */
const TAG_NAME_PRIORITY = 1;

interface TagNamesOptions {
  textareaRef: RefObject<IndependentScrollEditor | null>;
  syntaxStyle: SyntaxStyle;
  path: string | null;
  filetype: string;
  focused: boolean;
}

/** Highlights the tag name under the pointer and the one at the caret, each together with its partner. */
export function useTagNames({ textareaRef, syntaxStyle, path, filetype, focused }: TagNamesOptions) {
  const latest = useLatest({ filetype, focused });
  const hoveredRef = useRef<number | null>(null);
  const shownRef = useRef<TagName[]>([]);
  const foundRef = useRef<{ text: string; filetype: string; tags: TagName[] } | null>(null);
  const isEmpty = path === null;

  const show = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const text = textarea.plainText;
    const { filetype: language, focused: hasCaret } = latest.current;
    if (foundRef.current?.text !== text || foundRef.current.filetype !== language) {
      foundRef.current = { text, filetype: language, tags: findTags(text, language) };
    }
    const { tags } = foundRef.current;
    const hovered = hoveredRef.current;
    const caret = hasCaret && tags.length > 0 ? offsetOf(text, caretPosition(textarea, text)) : null;
    const names = new Set<TagName>();
    for (const tag of tags) {
      const isHovered = hovered !== null && hovered >= tag.start && hovered < tag.end;
      // The caret is between two characters, so it also touches the name at its end.
      const isAtCaret = caret !== null && caret >= tag.start && caret <= tag.end;
      if (!isHovered && !isAtCaret) continue;
      names.add(tag);
      if (tag.partner) names.add(tag.partner);
    }

    const next = [...names];
    if (next.length === shownRef.current.length && next.every((tag, i) => tag === shownRef.current[i])) return;
    shownRef.current = next;
    textarea.removeHighlightsByRef(TAG_NAME_REF);
    const styleId = syntaxStyle.getStyleId("tag.hover");
    for (const { start, end } of next) {
      if (styleId === null) break;
      const { line, ...columns } = spanOf(textarea, text, start, end);
      textarea.addHighlight(line, { ...columns, styleId, priority: TAG_NAME_PRIORITY, hlRef: TAG_NAME_REF });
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

  // Another tab has another text, and without focus there is no caret.
  useEffect(show, [show, path, filetype, focused]);

  return (event: MouseEvent) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const isPointing = event.type === "move" || event.type === "over" || event.type === "down" || event.type === "up";
    const position = isPointing ? textPositionAt(textarea, event.x, event.y) : null;
    hoveredRef.current = position && offsetOf(textarea.plainText, position);
    show();
  };
}
