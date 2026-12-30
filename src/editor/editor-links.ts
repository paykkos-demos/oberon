import { findLanguage } from "ts-syntax-highlighter";
import { findLinks } from "../highlighting/find-links";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";

const HOVERED_LINK_REF = 1;
const HOVERED_LINK_PRIORITY = 2;

export interface EditorSpan {
  line: number;
  start: number;
  end: number;
}

export interface EditorLink extends EditorSpan {
  url: string;
}

export function hasLinks(filetype: string): boolean {
  return findLanguage(filetype)?.id === "markdown";
}

export function linksInLine(textarea: IndependentScrollEditor, text: string, line: number): EditorLink[] {
  return findLinks(text).map(({ url, start }) => {
    const column = textarea.editBuffer.measureText(text.slice(0, start));
    return { url, line, start: column, end: column + textarea.editBuffer.measureText(url) };
  });
}

export function linkAt(textarea: IndependentScrollEditor, x: number, y: number): EditorLink | null {
  const { offsetX, offsetY } = textarea.editorView.getViewport();
  const line = y - textarea.y + offsetY;
  const column = x - textarea.x + offsetX;
  const text = textarea.plainText.split("\n")[line];
  if (text === undefined) return null;
  return linksInLine(textarea, text, line).find((link) => column >= link.start && column < link.end) ?? null;
}

export function showLink(textarea: IndependentScrollEditor, link: EditorSpan | null, styleId: number | null): void {
  textarea.removeHighlightsByRef(HOVERED_LINK_REF);
  if (link && styleId !== null) {
    const { line, start, end } = link;
    textarea.addHighlight(line, { start, end, styleId, priority: HOVERED_LINK_PRIORITY, hlRef: HOVERED_LINK_REF });
  }
  textarea.requestRender();
}
