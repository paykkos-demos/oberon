import { findTags } from "../highlighting/find-tags";
import { isMarkdown, tagSyntax } from "../highlighting/languages";
import { isComponent, isVoid, type TagName } from "../highlighting/tags";

const CLOSING: Partial<Record<string, string>> = { "{": "}", "[": "]", "(": ")" };
const OPENING: Partial<Record<string, string>> = { "}": "{", "]": "[", ")": "(" };
const BLOCK_WITH_COLON = new Set(["python", "yaml"]);

const hasBrackets = (filetype: string) => filetype !== "text" && !isMarkdown(filetype);

export const indentOf = (line: string) => /^[ \t]*/.exec(line)?.[0] ?? "";

export const lineStart = (text: string, index: number) => (index === 0 ? 0 : text.lastIndexOf("\n", index - 1) + 1);

/** A whole line of comment. In CSS, a star is a selector. */
const isComment = (line: string, filetype: string) =>
  /^\s*\/\//.test(line) || (/^\s*(\/\*|\*\s)/.test(line) && !/css|less|sass|styl/.test(filetype));

const opensElement = (source: string, { name, start }: TagName) =>
  source[start - 1] === "<" && (isComponent(name) || !isVoid(name));

/** The index of the `>` that ends a tag. Quotes and braces in its attributes can hold others. */
function endOfTag(source: string, from: number): number {
  let depth = 0;
  let quote = "";
  for (let i = from; i < source.length; i++) {
    const char = source[i];
    if (quote !== "") {
      if (char === quote) quote = "";
    } else if (char === '"' || char === "'") quote = char;
    else if (char === "{") depth++;
    else if (char === "}") depth--;
    else if (char === ">" && depth === 0) return i;
  }
  return -1;
}

function endsWithOpeningTag(source: string, filetype: string): boolean {
  const syntax = tagSyntax(filetype);
  if (syntax === null || !source.endsWith(">") || source.endsWith("/>")) return false;
  if (source.endsWith("<>")) return syntax !== "markup";
  const tag = findTags(source, filetype).at(-1);
  return tag !== undefined && opensElement(source, tag) && endOfTag(source, tag.end) === source.length - 1;
}

/**
 * What a text ends with, if the next line belongs one step further in. `closing` is what ends that block again, such as `}`, or
 * null if nothing does, as in Python.
 */
export function openingAtEnd(text: string, filetype: string): { closing: string | null } | null {
  const source = text.trimEnd();
  const line = source.slice(lineStart(source, source.length));
  if (line.length === 0 || lineStart(text, text.length) > source.length || isComment(line, filetype)) return null;
  if (filetype === "svelte" && /\{[#:][^{}]*\}$/.test(line)) return { closing: "{/" };
  const closing = CLOSING[line.at(-1) ?? ""];
  if (closing !== undefined && hasBrackets(filetype)) return { closing };
  if (line.endsWith(":") && BLOCK_WITH_COLON.has(filetype)) return { closing: null };
  return endsWithOpeningTag(source, filetype) ? { closing: "</" } : null;
}

/** The index of the bracket that a closing one would belong to, or -1. */
function openBracket(text: string, closing: string): number {
  const opening = OPENING[closing];
  let depth = 0;
  for (let i = text.length - 1; i >= 0; i--) {
    if (text[i] === closing) depth++;
    else if (text[i] === opening && depth-- === 0) return i;
  }
  return -1;
}

/** The index of the last tag that is still open, or -1. */
function openTag(text: string, filetype: string): number {
  const tag = findTags(text, filetype).findLast((each) => {
    if (each.partner || !opensElement(text, each)) return false;
    return text[endOfTag(text, each.end) - 1] !== "/";
  });
  const fragment = tagSyntax(filetype) === "markup" ? -1 : text.lastIndexOf("<>");
  const isOpen = fragment !== -1 && !text.includes("</>", fragment);
  return Math.max(tag?.start ?? -1, isOpen ? fragment : -1);
}

/**
 * The indentation for a line that the next character turns into the end of a block, such as `}` or the `/` of `</`. `text` ends at
 * the caret. Returns null if the character ends nothing, or is not the first thing in its line.
 */
export function closingIndent(text: string, char: string, filetype: string): string | null {
  const start = lineStart(text, text.length);
  const line = text.slice(start);
  const before = text.slice(0, start);
  let opening = -1;
  if (char in OPENING && line.trim() === "" && hasBrackets(filetype)) opening = openBracket(before, char);
  else if (char === "/" && line.trim() === "<" && tagSyntax(filetype) !== null) opening = openTag(before, filetype);
  return opening === -1 ? null : indentOf(text.slice(lineStart(text, opening)));
}
