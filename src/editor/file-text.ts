/** The text of a file, and what it takes to write it back the same way. */
export interface FileText {
  /** As the text element returns it: with plain line breaks and no byte order mark. */
  text: string;
  hasMark: boolean;
  /** The line break of the file, or the one after each line if they differ. */
  breaks: string | readonly string[];
}

const MARK = "\uFEFF";
const NEW_FILE: FileText = { text: "", hasMark: false, breaks: process.platform === "win32" ? "\r\n" : "\n" };

function lineBreaks(text: string): FileText["breaks"] {
  if (!text.includes("\r")) return text.includes("\n") ? "\n" : NEW_FILE.breaks;
  const all = text.match(/\r\n?|\n/g)!;
  return all.every((each) => each === all[0]) ? all[0] : all;
}

function mostCommon(breaks: readonly string[]): string {
  const count = (kind: string) => breaks.filter((each) => each === kind).length;
  return ["\n", "\r\n", "\r"].reduce((best, kind) => (count(kind) > count(best) ? kind : best));
}

/** Gives the lines above and below the changed ones their old line breaks, and new lines the most common one. */
function withBreaks(text: string, old: string, breaks: readonly string[]): string {
  const [lines, oldLines] = [text.split("\n"), old.split("\n")];
  const shorter = Math.min(lines.length, oldLines.length);
  let above = 0;
  while (above < shorter && lines[above] === oldLines[above]) above++;
  let below = 0;
  while (below < shorter - above && lines.at(-1 - below) === oldLines.at(-1 - below)) below++;

  const added = lines.length - oldLines.length;
  const common = mostCommon(breaks);
  const breakAfter = (i: number) => {
    if (i >= lines.length - below) return breaks[i - added];
    return i < oldLines.length - below ? breaks[i] : undefined;
  };
  return lines.map((line, i) => (i === lines.length - 1 ? line : line + (breakAfter(i) ?? common))).join("");
}

/** The bytes for a text in a file that was like `before`, or null for a new file. */
export function encodeText(text: string, before: FileText | null): Buffer {
  const { text: old, hasMark, breaks } = before ?? NEW_FILE;
  const body = typeof breaks === "string" ? text.replaceAll("\n", breaks) : withBreaks(text, old, breaks);
  return Buffer.from((hasMark ? MARK : "") + body);
}

/** `isExact` is false if the text cannot give the same bytes again, because they are not UTF-8. */
export function decodeText(bytes: Buffer): FileText & { isExact: boolean } {
  const all = bytes.toString("utf8");
  const hasMark = all.startsWith(MARK);
  const body = hasMark ? all.slice(1) : all;
  const file = { text: body.replace(/\r\n?/g, "\n"), hasMark, breaks: lineBreaks(body) };
  return { ...file, isExact: encodeText(file.text, file).equals(bytes) };
}
