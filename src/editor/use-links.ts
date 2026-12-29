import { useEffect, useRef, type RefObject } from "react";
import type { MouseEvent, SyntaxStyle } from "@opentui/core";
import { useKeyboard, useRenderer } from "@opentui/react";
import { hasLinks, linkAt, showActiveLink, type EditorLink } from "./editor-links";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import { useModifierReports } from "./use-modifier-reports";

const CTRL_KEYS = ["leftctrl", "rightctrl"];
const MODIFIER_KEY = /^(left|right)(ctrl|shift|alt|super|hyper|meta)$/;

interface LinksOptions {
  textareaRef: RefObject<IndependentScrollEditor | null>;
  syntaxStyle: SyntaxStyle;
  filetype: string;
  onOpenLink: (url: string) => void;
}

export function useLinks({ textareaRef, syntaxStyle, filetype, onOpenLink }: LinksOptions) {
  const renderer = useRenderer();
  const reportModifiers = useModifierReports();
  const hoveredRef = useRef<EditorLink | null>(null);
  const activeRef = useRef<EditorLink | null>(null);
  const draggedRef = useRef(false);

  const activate = (link: EditorLink | null) => {
    const textarea = textareaRef.current;
    if (!textarea || (link === null && activeRef.current === null)) return;
    activeRef.current = link;
    textarea.selectionLocked = link !== null;
    showActiveLink(textarea, link, syntaxStyle.getStyleId("markup.link.active"));
  };

  const hover = (link: EditorLink | null) => {
    const previous = hoveredRef.current;
    hoveredRef.current = link;
    const isSameLink = link?.line === previous?.line && link?.start === previous?.start;
    if (!isSameLink) reportModifiers(link !== null);
  };

  const leave = () => {
    hover(null);
    activate(null);
  };

  const onMouse = (event: MouseEvent) => {
    const textarea = textareaRef.current;
    if (!textarea || !hasLinks(filetype) || event.type === "out" || event.type === "scroll") {
      leave();
      return;
    }
    if (event.type === "down") draggedRef.current = false;
    if (event.type === "drag") draggedRef.current = true;

    hover(linkAt(textarea, event.x, event.y));
    activate(event.modifiers.ctrl && !draggedRef.current ? hoveredRef.current : null);
    if (event.type === "down" && !event.modifiers.ctrl) reportModifiers(false);

    if (event.type === "up") {
      if (event.button === 0 && activeRef.current) onOpenLink(activeRef.current.url);
      draggedRef.current = false;
    }
  };

  useKeyboard(
    (key) => {
      if (CTRL_KEYS.includes(key.name)) {
        activate(key.eventType === "release" ? null : hoveredRef.current);
      } else if (key.eventType !== "release" && !MODIFIER_KEY.test(key.name)) {
        reportModifiers(false);
        activate(null);
      }
    },
    { release: true },
  );

  useEffect(() => {
    const onBlur = () => activate(null);
    renderer.on("blur", onBlur);
    return () => {
      renderer.off("blur", onBlur);
    };
  });

  return onMouse;
}
