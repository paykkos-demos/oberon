import type { TextChunk } from "@opentui/core";

/** Where the rows of a line start and end, when it is wrapped between words, or inside of those that are too long. */
function rowsOf(line: string, width: number): Array<{ start: number; end: number }> {
  const rows: Array<{ start: number; end: number }> = [];
  let start = 0;
  let wordStart = 0;
  let used = 0;
  let index = 0;
  for (const character of line) {
    used += Bun.stringWidth(character);
    // A space may stand beyond the edge, where nobody sees it.
    if (used > width && character !== " " && index > start) {
      const end = wordStart > start ? wordStart : index;
      rows.push({ start, end });
      start = end;
      used = Bun.stringWidth(line.slice(start, index)) + Bun.stringWidth(character);
    }
    index += character.length;
    if (character === " ") wordStart = index;
  }
  return [...rows, { start, end: line.length }].map((row) => ({ ...row, end: row.start + line.slice(row.start, row.end).trimEnd().length }));
}

/** The chunks of the part of a line between two indexes. */
function slice(chunks: TextChunk[], start: number, end: number): TextChunk[] {
  let at = 0;
  return chunks.flatMap((chunk) => {
    const text = chunk.text.slice(Math.max(0, start - at), Math.max(0, end - at));
    at += chunk.text.length;
    return text === "" ? [] : [{ ...chunk, text }];
  });
}

/** Colored text as rows of at most this width. Unlike with OpenTUI's wrapping, the height is known before it is drawn. */
export function wrapChunks(chunks: readonly TextChunk[], width: number): TextChunk[][] {
  const lines: TextChunk[][] = [[]];
  for (const chunk of chunks) {
    for (const [index, text] of chunk.text.split("\n").entries()) {
      if (index > 0) lines.push([]);
      if (text !== "") lines[lines.length - 1].push({ ...chunk, text });
    }
  }
  return lines.flatMap((line) => {
    const text = line.map((chunk) => chunk.text).join("");
    return rowsOf(text, Math.max(1, width)).map(({ start, end }) => slice(line, start, end));
  });
}

export const rowWidth = (row: readonly TextChunk[]) => row.reduce((width, { text }) => width + Bun.stringWidth(text), 0);
