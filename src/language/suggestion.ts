/** An entry in the list of suggestions. All places are indexes in the text that the suggestions were asked for. */
export interface Suggestion {
  label: string;
  /** What it is, such as `function`. */
  kind: string;
  /** The module that it is imported from when it is accepted. */
  importFrom?: string;
  /** Replaces the text from `from` to the caret. */
  insertText: string;
  from: number;
  /** What the typed text is compared with. */
  filterText: string;
  sortText: string;
  /** The entry of the language server, to ask for its imports. */
  item?: object;
}

export interface Suggestions {
  /** Where the word at the caret starts. */
  from: number;
  items: Suggestion[];
  /** Whether more typing can bring entries that are not in the list yet. */
  isIncomplete: boolean;
  /** The changes outside of the word that an entry needs, which are its imports. */
  findImports: (suggestion: Suggestion) => Promise<TextEdit[]>;
}

/** Asks for suggestions at a caret. `trigger` is the character before it, if that and not a word is the reason. */
export type FindSuggestions = (
  path: string,
  caret: number,
  reason: { trigger?: string; isManual: boolean },
) => Promise<Suggestions | null>;

export interface TextEdit {
  start: number;
  end: number;
  text: string;
}

/** The kinds of the Language Server Protocol, which count from 1. */
const KINDS = [
  "text", "method", "function", "constructor", "property", "variable", "class", "interface", "module", "property", "unit",
  "value", "enum", "keyword", "snippet", "color", "file", "reference", "folder", "enum member", "constant", "struct",
  "event", "operator", "type",
];

export const kindName = (kind: number | undefined) => KINDS[(kind ?? 1) - 1] ?? "text";

/** What belongs to a name. In styles and markup, also a hyphen. */
const WORD_END = /[\p{L}\p{N}_$]*$/u;
const HYPHENATED_WORD_END = /[\p{L}\p{N}_$-]*$/u;

/** Where the word before the caret starts. It can be empty. */
export function wordStart(text: string, caret: number, withHyphens = false): number {
  const lineStart = text.lastIndexOf("\n", caret - 1) + 1;
  const line = text.slice(caret === 0 ? 0 : lineStart, caret);
  return caret - ((withHyphens ? HYPHENATED_WORD_END : WORD_END).exec(line)?.[0].length ?? 0);
}
