import type { TextPosition } from "../language/find-definition";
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

/** The index in the whole text. */
export function offsetOf(text: string, { line, character }: TextPosition): number {
  let lineStart = 0;
  for (let i = 0; i < line; i++) lineStart = text.indexOf("\n", lineStart) + 1;
  return lineStart + character;
}

export function positionOf(text: string, offset: number): TextPosition {
  const before = text.slice(0, offset).split("\n");
  return { line: before.length - 1, character: before[before.length - 1].length };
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
