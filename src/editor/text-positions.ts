import type { TextPosition, TextRange } from "../language/find-definition";
import { positionOf } from "../language/text-offsets";
import type { EditorSpan } from "./editor-links";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";

export function columnOf(textarea: IndependentScrollEditor, text: string, character: number): number {
  return textarea.editBuffer.measureText(text.slice(0, character));
}

function characterAt(textarea: IndependentScrollEditor, text: string, column: number): number {
  let low = 0;
  let high = text.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (columnOf(textarea, text, middle) <= column) low = middle;
    else high = middle - 1;
  }
  return low;
}

export function textPositionAt(textarea: IndependentScrollEditor, x: number, y: number): TextPosition | null {
  const { offsetX, offsetY } = textarea.editorView.getViewport();
  const line = textarea.lineAt(y - textarea.y + offsetY);
  const text = textarea.plainText.split("\n")[line];
  if (text === undefined || x < textarea.x) return null;
  const character = characterAt(textarea, text, x - textarea.x + offsetX);
  return /\S/.test(text[character] ?? "") ? { line, character } : null;
}

export function caretPosition(textarea: IndependentScrollEditor, text: string): TextPosition {
  const { row, col } = textarea.logicalCursor;
  return { line: row, character: characterAt(textarea, text.split("\n")[row] ?? "", col) };
}

/** The cells of a range that lies in one line. */
export function spanOf(textarea: IndependentScrollEditor, text: string, start: number, end: number): EditorSpan {
  const { line, character } = positionOf(text, start);
  const lineText = text.split("\n")[line];
  return {
    line,
    start: columnOf(textarea, lineText, character),
    end: columnOf(textarea, lineText, character + end - start),
  };
}

/** The name around a position, or null at a sign such as a bracket. */
export function wordAt(text: string, { line, character }: TextPosition): TextRange | null {
  const lineText = text.split("\n")[line] ?? "";
  if (!/[\p{L}\p{N}_$]/u.test(lineText[character] ?? "")) return null;
  const before = /[\p{L}\p{N}_$]*$/u.exec(lineText.slice(0, character))?.[0].length ?? 0;
  const after = /^[\p{L}\p{N}_$]*/u.exec(lineText.slice(character))?.[0].length ?? 0;
  return { start: { line, character: character - before }, end: { line, character: character + after } };
}
