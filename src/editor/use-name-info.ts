import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { BoxRenderable, MouseEvent } from "@opentui/core";
import { loadHighlighter } from "../highlighting/colored-text";
import { hasDefinitions } from "../language/component-files";
import type { TextPosition, TextRange } from "../language/find-definition";
import type { NameInfo } from "../language/find-info";
import type { CodeEditorPanelProps } from "./editor-panel-props";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import { textPositionAt, wordAt } from "./text-positions";
import { useLinkKeys } from "./use-link-keys";

export const INFO_DELAY_MS = 1000;
/** The question is sent earlier, so that the answer is there in time. */
const ASK_DELAY_MS = 500;

interface NameInfoOptions {
  textareaRef: RefObject<IndependentScrollEditor | null>;
  path: string | null;
  /** Whether the text is visible and nothing covers it. */
  isActive: boolean;
  /** The size of the panel. Another one moves the text. */
  size: string;
  findInfo: CodeEditorPanelProps["findInfo"];
}

const covers = ({ start, end }: TextRange, { line, character }: TextPosition) =>
  (line > start.line || (line === start.line && character >= start.character)) &&
  (line < end.line || (line === end.line && character < end.character));

const isInside = (box: BoxRenderable | null, { x, y }: MouseEvent) =>
  box !== null && !box.isDestroyed && x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height;

/** Shows what is known about a name once the pointer has rested on it. */
export function useNameInfo({ textareaRef, path, isActive, size, findInfo }: NameInfoOptions) {
  const [info, setInfo] = useState<NameInfo | null>(null);
  const boxRef = useRef<BoxRenderable | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** The name that the pointer is on. Another object means that it was left in the meantime. */
  const nameRef = useRef<TextRange | null>(null);

  const hide = useCallback(() => {
    clearTimeout(timerRef.current);
    nameRef.current = null;
    setInfo(null);
  }, []);

  const wait = (asked: string, position: TextPosition, name: TextRange) => {
    hide();
    nameRef.current = name;
    const ask = async () => {
      const [found] = await Promise.all([findInfo(asked, position), loadHighlighter(), Bun.sleep(INFO_DELAY_MS - ASK_DELAY_MS)]);
      if (!found || nameRef.current !== name) return;
      nameRef.current = found.range;
      setInfo(found);
    };
    timerRef.current = setTimeout(() => void ask(), ASK_DELAY_MS);
  };

  const onMouse = (event: MouseEvent) => {
    const textarea = textareaRef.current;
    // The pointer may move onto the box, to scroll it.
    if (event.type === "out" && isInside(boxRef.current, event)) return;
    const isPointing = event.type === "move" || event.type === "over";
    const position = isPointing && textarea ? textPositionAt(textarea, event.x, event.y) : null;
    if (!textarea || !position || path === null || !isActive || !hasDefinitions(path)) return hide();
    if (nameRef.current && covers(nameRef.current, position)) return;
    const name = wordAt(textarea.plainText, position);
    if (name) wait(path, position, name);
    else hide();
  };

  const onBoxOut = (event: MouseEvent) => {
    if (isInside(boxRef.current, event)) return;
    const textarea = textareaRef.current;
    const position = textarea && textPositionAt(textarea, event.x, event.y);
    if (!position || !nameRef.current || !covers(nameRef.current, position)) hide();
  };

  useLinkKeys({ onPrimary: () => {}, onAlt: () => {}, onLeave: hide });
  useEffect(() => hide, [hide, path, isActive, size]);

  return { info, boxRef, onMouse, onBoxOut };
}
