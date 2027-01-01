import type { Highlighter, TokenLine } from "ts-syntax-highlighter";
import { spansOf } from "../editor/highlight-painter";
import { tokenizeSource } from "../highlighting/tokenize";
import type { ChangedText } from "./ChangedText";
import type { DiffLine } from "./file-diff";

/** Colors the code. The old and the new text are read apart, because both at once are no valid code. */
export function paintDiff(
  element: ChangedText,
  lines: readonly DiffLine[],
  highlighter: Highlighter,
  filetype: string,
  resolveStyleId: (styleName: string) => number | null,
): void {
  const tokensWithout = (kind: DiffLine["kind"]): Map<DiffLine, TokenLine> => {
    const side = lines.filter((line) => line.kind !== kind);
    // Without a line that only this side has, the other one has all colors.
    if (!side.some((line) => line.kind !== "same") && kind === "added") return new Map();
    const tokens = tokenizeSource(highlighter, side.map(({ text }) => text).join("\n"), filetype);
    return new Map(tokens.flatMap((each) => (side[each.line - 1] ? [[side[each.line - 1], each] as const] : [])));
  };
  const [before, after] = [tokensWithout("added"), tokensWithout("removed")];

  element.clearAllHighlights();
  lines.forEach((line, row) => {
    const tokens = (line.kind === "removed" ? before : after).get(line)?.tokens ?? [];
    for (const span of spansOf(element, line.text, tokens, resolveStyleId)) element.addHighlight(row, span);
  });
}
