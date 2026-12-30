import type { TextPosition } from "../language/find-definition";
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
  const line = y - textarea.y + offsetY;
  const text = textarea.plainText.split("\n")[line];
  if (text === undefined || x < textarea.x) return null;
  const character = characterAt(textarea, text, x - textarea.x + offsetX);
  return /\S/.test(text[character] ?? "") ? { line, character } : null;
}
