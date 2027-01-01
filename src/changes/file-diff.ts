export interface DiffLine {
  kind: "same" | "added" | "removed";
  text: string;
  /** Its number before the change, counted from 1. Added lines have none. */
  before?: number;
  /** Its number after the change. Removed lines have none. */
  after?: number;
}

/** The text of a file with its changes, one line below the other. */
export interface FileDiff {
  lines: readonly DiffLine[];
  /** What to say if there are no lines. */
  note: string;
  /** The old path of a renamed or copied file. */
  from?: string;
}

const HUNK = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;
const KINDS: Partial<Record<string, DiffLine["kind"]>> = { " ": "same", "+": "added", "-": "removed" };

/** The line breaks of Windows are no part of a line, and others would add lines to the text element. */
const withoutBreaks = (text: string) => text.replace(/\r$/, "").replaceAll("\r", "␍");

function noteFor(header: string): string {
  if (/^Binary files /m.test(header)) return "This file is not text, so its changes cannot be shown.";
  if (/^(rename|copy) from /m.test(header)) return "Only the path is different, not the text.";
  if (/^new file mode /m.test(header)) return "This file is new and empty.";
  if (/^deleted file mode /m.test(header)) return "This file was empty.";
  if (/^old mode /m.test(header)) return "Only the permissions have changed.";
  return "no changes";
}

/** Reads the output of `git diff` for one file. */
export function parseDiff(output: string): FileDiff {
  const lines: DiffLine[] = [];
  let header = "";
  let isInHunk = false;
  let before = 0;
  let after = 0;

  const rows = output.split("\n");
  // The output ends with a line break.
  if (rows.at(-1) === "") rows.pop();
  for (const row of rows) {
    const hunk = HUNK.exec(row);
    if (hunk) {
      isInHunk = true;
      [before, after] = [Number(hunk[1]), Number(hunk[2])];
      continue;
    }
    // With `diff.suppressBlankEmpty`, git leaves out the space of empty lines.
    const kind = isInHunk ? KINDS[row[0] ?? " "] : undefined;
    if (kind) {
      const text = withoutBreaks(row.slice(1));
      lines.push({ kind, text, ...(kind !== "added" && { before: before++ }), ...(kind !== "removed" && { after: after++ }) });
    } else if (!row.startsWith("\\")) {
      // A change of the type, such as from a file to a link, has a second part with a header of its own.
      isInHunk = false;
      header += `${row}\n`;
    }
  }
  return { lines, note: lines.length > 0 ? "" : noteFor(header) };
}

/** The first row of each block of changed lines. */
export function changeStarts({ lines }: Pick<FileDiff, "lines">): number[] {
  return lines.flatMap(({ kind }, row) => (kind !== "same" && (lines[row - 1]?.kind ?? "same") === "same" ? [row] : []));
}

/** Where a row is after the file has changed again. The old lines tell, because they stay the same meanwhile. */
export function movedRow(from: readonly DiffLine[], to: readonly DiffLine[], row: number): number {
  let known = Math.min(row, from.length - 1);
  while (known >= 0 && from[known].before === undefined) known--;
  if (known < 0) return row;
  const next = to.findIndex(({ before }) => before === from[known].before);
  return next === -1 ? row : next + row - known;
}
