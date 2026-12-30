import type { TextRange } from "./find-definition";

const KEYWORDS = new Set(
  (
    "abstract accessor async await break case catch class const constructor continue declare default do else enum " +
    "export extends finally for function get if implements import in interface let namespace new private protected " +
    "public readonly return set static switch throw try type var void while with yield"
  ).split(" "),
);

function textIn(lines: string[], { start, end }: TextRange): string {
  return start.line === end.line ? (lines[start.line] ?? "").slice(start.character, end.character) : "";
}

export function isEnclosingKeyword(content: string, origin: TextRange, target: TextRange): boolean {
  const lines = content.split("\n");
  const word = textIn(lines, origin);
  return KEYWORDS.has(word) && word !== textIn(lines, target);
}
