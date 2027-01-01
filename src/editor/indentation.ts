/** One step of indentation. */
export interface IndentStyle {
  usesTabs: boolean;
  size: number;
}

/** Lines that are read to find out how a file is indented, as in VS Code. */
const MAX_LINES = 10_000;
/** The first one wins if two are equally common. */
const SIZES = [2, 4, 6, 8, 3, 5, 7];

/** For files without indented lines. The defaults of VS Code. */
function defaultStyle(filetype: string): IndentStyle {
  return { usesTabs: filetype === "go" || filetype === "makefile", size: filetype === "yaml" || filetype === "yml" ? 2 : 4 };
}

/** The indentation that most lines of a text use. */
export function indentStyleOf(text: string, filetype: string): IndentStyle {
  const fallback = defaultStyle(filetype);
  const steps = new Map<number, number>();
  let tabs = 0;
  let spaces = 0;
  let last = 0;
  for (const line of text.split("\n", MAX_LINES)) {
    const indent = /^[ \t]*/.exec(line)?.[0] ?? "";
    if (indent.length === line.length) continue;
    if (indent.includes("\t")) {
      tabs++;
      continue;
    }
    // The lines of a block comment are one column further in.
    if (line[indent.length] === "*") continue;
    if (indent.length > 1) spaces++;
    const step = Math.abs(indent.length - last);
    steps.set(step, (steps.get(step) ?? 0) + 1);
    last = indent.length;
  }
  if (tabs === 0 && spaces === 0) return fallback;
  if (tabs > spaces) return { usesTabs: true, size: 4 };
  const count = (size: number) => steps.get(size) ?? 0;
  const size = SIZES.reduce((best, each) => (count(each) > count(best) ? each : best));
  return { usesTabs: false, size: count(size) > 0 ? size : fallback.size };
}

/** The column behind a text, with tabs that reach to the next stop. */
function columnAfter(text: string, size: number): number {
  let column = 0;
  for (const char of text) column += char === "\t" ? size - (column % size) : Bun.stringWidth(char);
  return column;
}

/** What Tab inserts behind the text before it in the line: as much as is missing to the next stop. */
export function indentAfter(before: string, { usesTabs, size }: IndentStyle): string {
  return usesTabs ? "\t" : " ".repeat(size - (columnAfter(before, size) % size));
}

/** The indentation of a line after moving it by one step, to the next or the last stop. */
export function shiftedIndent(line: string, direction: "in" | "out", { usesTabs, size }: IndentStyle): string {
  const indent = /^[ \t]*/.exec(line)?.[0] ?? "";
  const width = columnAfter(indent, size);
  // The stars of a block comment stay one column further in than its first line.
  const extra = line[indent.length] === "*" && width % size === 1 ? 1 : 0;
  const level = (width - extra) / size;
  const next = direction === "in" ? Math.floor(level) + 1 : Math.max(0, Math.ceil(level) - 1);
  return (usesTabs ? "\t".repeat(next) : " ".repeat(next * size)) + " ".repeat(extra);
}
