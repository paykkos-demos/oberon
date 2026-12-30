import { useEffect, useRef, type RefObject } from "react";
import type { MouseEvent, SyntaxStyle } from "@opentui/core";
import { useKeyboard, useRenderer } from "@opentui/react";
import { hasLinks, linkAt, showLink, type EditorLink } from "./editor-links";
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
  const isActiveRef = useRef(false);
  const draggedRef = useRef(false);

  const show = (link: EditorLink | null, ctrl: boolean) => {
    const textarea = textareaRef.current;
    const previous = hoveredRef.current;
    if (!textarea || (link === null && previous === null)) return;
    hoveredRef.current = link;
    isActiveRef.current = link !== null && ctrl;
    textarea.selectionLocked = isActiveRef.current;
    showLink(textarea, link, syntaxStyle.getStyleId(ctrl ? "markup.link.active" : "markup.link.hover"));
    const isSameLink = link?.line === previous?.line && link?.start === previous?.start;
    if (!isSameLink) reportModifiers(link !== null);
  };

  const leave = () => show(null, false);

  const onMouse = (event: MouseEvent) => {
    const textarea = textareaRef.current;
    if (!textarea || !hasLinks(filetype) || event.type === "out" || event.type === "scroll") {
      leave();
      return;
    }
    if (event.type === "down") draggedRef.current = false;
    if (event.type === "drag") draggedRef.current = true;

    show(draggedRef.current ? null : linkAt(textarea, event.x, event.y), event.modifiers.ctrl);
    if (event.type === "down" && !event.modifiers.ctrl) reportModifiers(false);

    if (event.type === "up") {
      if (event.button === 0 && isActiveRef.current && hoveredRef.current) onOpenLink(hoveredRef.current.url);
      draggedRef.current = false;
    }
  };

  useKeyboard(
    (key) => {
      if (CTRL_KEYS.includes(key.name)) {
        show(hoveredRef.current, key.eventType !== "release");
      } else if (key.eventType !== "release" && !MODIFIER_KEY.test(key.name)) {
        leave();
      }
    },
    { release: true },
  );

  useEffect(() => {
    renderer.on("blur", leave);
    return () => {
      renderer.off("blur", leave);
    };
  });

  return onMouse;
}
