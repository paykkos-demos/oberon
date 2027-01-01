import type { TextPosition } from "./find-definition";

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
