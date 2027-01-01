import { useRef, type RefObject } from "react";
import type { MouseEvent, SyntaxStyle } from "@opentui/core";
import { rangesInTags } from "../highlighting/find-tags";
import { hasDefinitions } from "../language/component-files";
import type { Definition, TextPosition } from "../language/find-definition";
import { offsetOf } from "../language/text-offsets";
import { isPrimaryClick } from "../shared/primary-modifier";
import { useLatest } from "../shared/use-latest";
import { showLink } from "./editor-links";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import { spanOf, textPositionAt } from "./text-positions";
import { useLinkKeys } from "./use-link-keys";
import { useModifierReports } from "./use-modifier-reports";

interface DefinitionLinksOptions {
  textareaRef: RefObject<IndependentScrollEditor | null>;
  syntaxStyle: SyntaxStyle;
  path: string | null;
  filetype: string;
  findDefinition: (path: string, position: TextPosition) => Promise<Definition | null>;
  onOpenDefinition: (path: string, position: TextPosition) => void;
}

function covers({ origin }: Definition, { line, character }: TextPosition): boolean {
  return line === origin.start.line && character >= origin.start.character && character < origin.end.character;
}

export function useDefinitionLinks(options: DefinitionLinksOptions) {
  const { textareaRef, syntaxStyle, path, filetype, findDefinition, onOpenDefinition } = options;
  const reportModifiers = useModifierReports();
  const pathRef = useLatest(path);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const shownRef = useRef<Definition | null>(null);
  const lookupRef = useRef(0);
  const askedRef = useRef<TextPosition | null>(null);
  const clickRef = useRef(0);
  const draggedRef = useRef(false);

  const hide = () => {
    lookupRef.current++;
    askedRef.current = null;
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.selectionLocked = false;
    if (shownRef.current) showLink(textarea, [], null);
    shownRef.current = null;
  };

  const leave = () => {
    if (!pointerRef.current) return;
    pointerRef.current = null;
    clickRef.current++;
    hide();
    reportModifiers(false);
  };

  const underline = async () => {
    const textarea = textareaRef.current;
    const pointer = pointerRef.current;
    if (!textarea || !pointer || path === null) return;
    const position = textPositionAt(textarea, pointer.x, pointer.y);
    if (position && shownRef.current && covers(shownRef.current, position)) return;
    const asked = askedRef.current;
    if (position && asked?.line === position.line && asked.character === position.character) return;
    hide();
    if (!position) return;
    askedRef.current = position;
    textarea.selectionLocked = true;
    const lookup = lookupRef.current;
    const definition = await findDefinition(path, position);
    if (!definition || lookup !== lookupRef.current || pathRef.current !== path) return;
    const { start, end } = definition.origin;
    const text = textarea.plainText;
    const name = { start: offsetOf(text, start), end: offsetOf(text, end) };
    // The name in the other tag of an element looks the same.
    const inTags = rangesInTags(text, filetype, name.start, name.end);
    const spans = (inTags ?? [name]).map((range) => spanOf(textarea, text, range.start, range.end));
    shownRef.current = definition;
    showLink(textarea, spans, syntaxStyle.getStyleId(inTags ? "tag.definition" : "markup.link.active"));
  };

  const open = async (x: number, y: number) => {
    const textarea = textareaRef.current;
    const position = textarea && textPositionAt(textarea, x, y);
    if (!position || path === null) return;
    const click = ++clickRef.current;
    const definition = await findDefinition(path, position);
    if (!definition || click !== clickRef.current || pathRef.current !== path) return;
    leave();
    onOpenDefinition(definition.path, definition.position);
  };

  const onMouse = (event: MouseEvent) => {
    if (path === null || !hasDefinitions(path) || event.type === "out" || event.type === "scroll") {
      leave();
      return;
    }
    const primary = isPrimaryClick(event.modifiers);
    pointerRef.current = { x: event.x, y: event.y };
    if (event.type === "down") {
      draggedRef.current = false;
      clickRef.current++;
      if (!primary) reportModifiers(false);
    }
    if (event.type === "drag") draggedRef.current = true;
    if (event.type === "move" || event.type === "over") reportModifiers(true);

    if (primary && !draggedRef.current) void underline();
    else hide();

    if (event.type === "up") {
      if (event.button === 0 && primary && !draggedRef.current) void open(event.x, event.y);
      draggedRef.current = false;
    }
  };

  useLinkKeys({
    onPrimary: (held) => {
      if (!pointerRef.current) return;
      if (held) void underline();
      else hide();
    },
    onAlt: () => reportModifiers(false),
    onLeave: leave,
  });

  return onMouse;
}
