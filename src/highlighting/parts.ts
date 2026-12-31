import type { Token, TokenLine } from "ts-syntax-highlighter";

/** A piece of the source with one color. Parts are in order and do not overlap. */
export interface Part {
  start: number;
  end: number;
  type: string;
  scopes?: string[];
}

const ENTITY = /&(?:#\d+|#x[\da-f]+|\w+);/gi;

/** Adds a text, with its character references such as `&amp;` as parts of their own. */
export function addText(parts: Part[], source: string, start: number, end: number): void {
  let from = start;
  for (const match of source.slice(start, end).matchAll(ENTITY)) {
    const at = start + match.index;
    if (at > from) parts.push({ start: from, end: at, type: "text" });
    from = at + match[0].length;
    parts.push({ start: at, end: from, type: "constant" });
  }
  if (end > from) parts.push({ start: from, end, type: "text" });
}

/** Turns the library's tokens into parts. `offset` is where their text starts in the source. */
export function toParts(lines: TokenLine[], text: string, offset = 0): Part[] {
  const parts: Part[] = [];
  let lineStart = offset;
  text.split("\n").forEach((line, index) => {
    for (const { type, scopes, content, offset: column } of lines[index]?.tokens ?? []) {
      parts.push({ start: lineStart + column, end: lineStart + column + content.length, type, scopes });
    }
    lineStart += line.length + 1;
  });
  return parts;
}

/** Puts `top` over `base`, which keeps what is left of its parts. */
export function overlay(base: Part[], top: Part[]): Part[] {
  const result: Part[] = [];
  let next = 0;
  const addBase = (from: number, to: number) => {
    while (next < base.length && base[next].end <= from) next++;
    for (let i = next; i < base.length && base[i].start < to; i++) {
      result.push({ ...base[i], start: Math.max(from, base[i].start), end: Math.min(to, base[i].end) });
    }
  };
  let position = 0;
  for (const part of top) {
    addBase(position, part.start);
    result.push(part);
    position = part.end;
  }
  addBase(position, Infinity);
  return result;
}

/** Cuts the parts at the line breaks. Text without a part gets the default color. */
export function toLines(source: string, parts: Part[]): TokenLine[] {
  let lineStart = 0;
  let next = 0;
  return source.split("\n").map((text, index) => {
    const line = index + 1;
    const lineEnd = lineStart + text.length;
    const tokens: Token[] = [];
    const add = (from: number, to: number, type: string, scopes: string[] = []) => {
      if (to > from) tokens.push({ type, scopes, line, offset: from - lineStart, content: source.slice(from, to) });
    };
    let position = lineStart;
    while (next < parts.length && parts[next].start < lineEnd) {
      const { start, end, type, scopes } = parts[next];
      add(position, start, "text");
      position = Math.max(position, Math.min(end, lineEnd));
      add(Math.max(start, lineStart), position, type, scopes);
      if (end > lineEnd) break;
      next++;
    }
    add(position, lineEnd, "text");
    lineStart = lineEnd + 1;
    return { line, tokens };
  });
}
