import { useRef, type RefObject } from "react";
import type { MouseEvent, SyntaxStyle } from "@opentui/core";
import { isPrimaryClick } from "../shared/primary-modifier";
import { hasLinks, linkAt, showLink, type EditorLink } from "./editor-links";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import { useLinkKeys } from "./use-link-keys";
import { useModifierReports } from "./use-modifier-reports";

interface LinksOptions {
  textareaRef: RefObject<IndependentScrollEditor | null>;
  syntaxStyle: SyntaxStyle;
  filetype: string;
  onOpenLink: (url: string) => void;
}

export function useLinks({ textareaRef, syntaxStyle, filetype, onOpenLink }: LinksOptions) {
  const reportModifiers = useModifierReports();
  const hoveredRef = useRef<EditorLink | null>(null);
  const isActiveRef = useRef(false);
  const draggedRef = useRef(false);

  const show = (link: EditorLink | null, primary: boolean) => {
    const textarea = textareaRef.current;
    const previous = hoveredRef.current;
    if (!textarea || (link === null && previous === null)) return;
    hoveredRef.current = link;
    isActiveRef.current = link !== null && primary;
    textarea.selectionLocked = isActiveRef.current;
    showLink(textarea, link ? [link] : [], syntaxStyle.getStyleId(primary ? "markup.link.active" : "markup.link.hover"));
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
    const primary = isPrimaryClick(event.modifiers);
    if (event.type === "down") draggedRef.current = false;
    if (event.type === "drag") draggedRef.current = true;

    show(draggedRef.current ? null : linkAt(textarea, event.x, event.y), primary);
    if (event.type === "down" && !primary) reportModifiers(false);

    if (event.type === "up") {
      if (event.button === 0 && isActiveRef.current && hoveredRef.current) onOpenLink(hoveredRef.current.url);
      draggedRef.current = false;
    }
  };

  useLinkKeys({
    onPrimary: (held) => show(hoveredRef.current, held),
    onAlt: () => reportModifiers(false),
    onLeave: leave,
  });

  return onMouse;
}
