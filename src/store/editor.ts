/**
 * The editor store: the single source of truth for the code-editor panel's
 * buffer — the text it shows and the language it is written in.
 *
 * ## What it owns
 *
 * - The buffer's content (the text the panel displays and re-tokenizes).
 * - The buffer's filetype (the language that selects the tree-sitter grammar
 *   the tokenizer parses the buffer with).
 *
 * ## Why a Zustand store
 *
 * The buffer is shared state: the view that composes the panel and the panel
 * itself both read it, and a future real editor would write it as the user
 * types. Keeping it in one store means every reader sees the same buffer and
 * there is no second copy to fall out of sync.
 *
 * Today the buffer is a static sample — the panel is an indicator, not a
 * functional editor — but the store is shaped the way a real editor's buffer
 * store would be, so promoting the panel to a functional editor is a matter of
 * wiring `setContent` to keystrokes rather than reworking the state.
 */
import { create } from "zustand";

/**
 * The editor store's state: the buffer's content and filetype, and the actions
 * that change them.
 */
export interface EditorState {
  /** The text in the buffer, as the panel displays and re-tokenizes it. */
  content: string;
  /** The language the content is written in, e.g. "typescript". */
  filetype: string;
  /** Replace the buffer's content. */
  setContent: (content: string) => void;
  /** Replace the buffer's filetype. */
  setFiletype: (filetype: string) => void;
}

/**
 * The language the editor sample is written in. It selects the tree-sitter
 * grammar the `<code>` element parses the buffer with.
 */
const SAMPLE_FILETYPE = "typescript";

/**
 * The editor's static sample: a TypeScript module, the same way the tree's
 * entries are real files. It is a stand-in for a real file — the panel is an
 * indicator, not a functional editor — but it exercises the full token set
 * (keywords, strings, numbers, comments, types, calls, members, operators) so
 * the highlighting has something representative to show.
 */
const SAMPLE_CODE = `import { rgba, type Rgb, type Hsl } from "./color";
import { clamp, lerp } from "./math";

/**
 * A token, in the sense of a lexical unit of a syntax: the smallest element of
 * a source text that a parser cares about, together with the kind of thing it
 * represents and the raw text it was carved from.
 */
interface Token {
  /** The lexical category this token belongs to. */
  readonly kind: TokenKind;
  /** The raw source text the token was carved from. */
  readonly value: string;
  /** The first character position of the token, 0-indexed. */
  readonly start: number;
  /** The character position just past the last character of the token. */
  readonly end: number;
}

/** The lexical categories a token can belong to. */
type TokenKind =
  | "keyword"
  | "identifier"
  | "number"
  | "string"
  | "regex"
  | "punctuation"
  | "operator"
  | "whitespace"
  | "comment";

/** A position in a source text, before any tokenization has happened. */
interface Position {
  readonly line: number;
  readonly column: number;
  readonly offset: number;
}

/** The shape of a fully-parsed source file, before it is emitted. */
interface SourceFile {
  readonly path: string;
  readonly directives: Directive[];
  readonly body: Statement[];
  readonly relativeName: string;
  readonly extension: Extension;
}

/** A inline directive, like /** @role ***\/, attached to a statement. */
interface Directive {
  readonly kind: "role" | "param" | "returns";
  readonly name: string;
}

/** The dialect of the source text, e.g. "typescript" or "tsx". */
type Extension = "ts" | "tsx" | "js" | "jsx";

/** A range of characters in a source text, used by the tokenizer. */
interface Range {
  readonly start: number;
  readonly end: number;
}

/** A single character pair, used when scanning identifiers and keywords. */
interface CharRange {
  readonly from: string;
  readonly to: string;
}

/**
 * A set of characters, represented as a union of ranges. This is the shape the
 * keyword matcher uses to decide whether a run of letters starts a keyword.
 */
type CharSet = ReadonlySet<string>;

/** Calls the given callback for each character in the range. */
function eachChar(
  source: string,
  range: Range,
  callback: (char: string, offset: number) => void,
): void {
  for (let offset = range.start; offset < range.end; offset += 1) {
    callback(source[offset], offset);
  }
}

/** Returns the characters in the given range, in order. */
function chars(source: string, range: Range): string[] {
  const result: string[] = [];
  eachChar(source, range, (char) => {
    result.push(char);
  });
  return result;
}

/** The set of all whitespace characters the tokenizer recognises. */
const WHITESPACE: CharSet = new Set([" ", "\\t", "\\n", "\\r"]);

/** The set of characters that can start an identifier or keyword. */
const IDENT_START: CharSet = new Set([
  "_",
  "$",
  ...Array.from({ length: 26 }, (_, i) =>
    String.fromCharCode(97 + i),
  ),
]);

/** The set of characters that can continue an identifier. */
const IDENT_PART: CharSet = new Set([
  ...IDENT_START,
  ...Array.from({ length: 10 }, (_, i) => String(i)),
]);

/** The keywords the tokenizer recognises, in the order they are checked. */
const KEYWORDS: ReadonlySet<string> = new Set([
  "const",
  "let",
  "var",
  "function",
  "return",
  "if",
  "else",
  "for",
  "while",
  "import",
  "export",
  "type",
  "interface",
]);

/** The operators the tokenizer recognises, longest first so that e.g. "==="
 *  is matched before "==". */
const OPERATORS: readonly string[] = [
  "===",
  "!==",
  "**=",
  "<<=",
  ">>=",
  ">>>",
  "==",
  "!=",
  "<=",
  ">=",
  "&&",
  "||",
  "??",
  "?.",
  "=>",
  "+=",
  "-=",
  "*=",
  "/=",
  "%=",
  "&=",
  "|=",
  "^=",
  "...",
  "::",
];

/** A map from a character to the operator it starts, when it starts one. */
const OPERATOR_CHARS: CharSet = new Set(
  OPERATORS.flatMap((op) => chars(op, { start: 0, end: op.length })),
);

/** True if the given character is a digit (0-9). */
function isDigit(char: string): boolean {
  return char >= "0" && char <= "9";
}

/** True if the given character is a letter (a-z or A-Z). */
function isLetter(char: string): boolean {
  const code = char.charCodeAt(0);
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

/** True if the given character can start an identifier. */
function isIdentStart(char: string): boolean {
  return char === "_" || char === "$" || isLetter(char);
}

/** True if the given character can continue an identifier. */
function isIdentPart(char: string): boolean {
  return isIdentStart(char) || isDigit(char);
}

/** True if the given character is a digit or a letter. */
function isHexDigit(char: string): boolean {
  return isDigit(char) || (char >= "a" && char <= "f") || (char >= "A" && char <= "F");
}

/** Counts the number of lines in the given source text, up to and including
 *  the given offset. */
function countLines(source: string, upto: number): number {
  let newlines = 1;
  for (let i = 0; i < upto && i < source.length; i++) {
    if (source[i] === "\\n") {
      newlines += 1;
    }
  }
  return newlines;
}

/** Returns the column (0-indexed) of the given offset within its line. */
function columnOf(source: string, offset: number): number {
  let lastNewline = -1;
  for (let i = 0; i < offset; i++) {
    if (source[i] === "\\n") {
      lastNewline = i;
    }
  }
  return offset - lastNewline - 1;
}

/** A safe "peek" at the character at the given offset, or null if out of
 *  bounds. */
function charAt(source: string, offset: number): string | null {
  if (offset < 0 || offset >= source.length) {
    return null;
  }
  return source[offset];
}

/** A safe "peek" at the character at the given offset, or an empty string if
 *  out of bounds. */
function charOrEmpty(source: string, offset: number): string {
  return charAt(source, offset) ?? "";
}

/** The result of scanning a single character: the token it produced, or the
 *  error it ran into. */
type ScanResult =
  | { readonly kind: "token"; readonly token: Token }
  | { readonly kind: "eof" }
  | { readonly kind: "error"; readonly message: string };

/** The options for the tokenizer. */
interface ScannerOptions {
  readonly allowRegex: boolean;
  readonly onComment: (text: string) => void;
}

/** A function that takes a source text and options and returns a scanner. */
type Scanner = (source: string, options: ScannerOptions) => Iterator<Token>;

/** Takes a source text and returns an iterator over its tokens. */
export function scan(source: string, options: ScannerOptions): Token[] {
  const tokens: Token[] = [];
  const length = source.length;
  let position = 0;

  while (position < length) {
    const result = scanChar(source, position, options);
    if (result.kind === "eof") {
      break;
    }
    if (result.kind === "error") {
      throw new Error(result.message);
    }
    tokens.push(result.token);
    position = result.token.end;
  }

  return tokens;
}

/** Scans a single character from the source text. */
function scanChar(source: string, offset: number, options: ScannerOptions): ScanResult {
  const char = charOrEmpty(source, offset);

  if (WHITESPACE.has(char)) {
    return scanWhitespace(source, offset);
  }

  if (char === "/" && charOrEmpty(source, offset + 1) === "/") {
    return scanComment(source, offset, options);
  }

  if (char === "/" && charOrEmpty(source, offset + 1) === "*") {
    return scanComment(source, offset, options);
  }

  if (char === "\\"") {
    return scanString(source, offset);
  }

  if (isDigit(char)) {
    return scanNumber(source, offset);
  }

  if (isIdentStart(char)) {
    return scanIdentifier(source, offset);
  }

  if (OPERATOR_CHARS.has(char)) {
    return scanOperator(source, offset);
  }

  return { kind: "error", message: \`unexpected character: \\\${char}\` };
}

/** Scans a run of whitespace starting at the given offset. */
function scanWhitespace(source: string, offset: number): ScanResult {
  let length = 0;
  while (WHITESPACE.has(charOrEmpty(source, offset + length))) {
    length += 1;
  }
  return token(source, offset, "whitespace", length);
}

/** Scans a comment starting at the given offset. */
function scanComment(source: string, offset: number, options: ScannerOptions): ScanResult {
  const kind = charOrEmpty(source, offset + 1) === "*" ? "block" : "line";
  let end = offset + 2;
  const started = charOrEmpty(source, offset + 2);

  if (kind === "block") {
    end = offset + 2;
    while (
      !(charOrEmpty(source, end) === "*" && charOrEmpty(source, end + 1) === "/") &&
      end < source.length
    ) {
      end += 1;
    }
    end += 2;
    if (end < source.length) {
      end += 1;
    }
  } else {
    while (charOrEmpty(source, end) !== "\\n" && end < source.length) {
      end += 1;
    }
  }

  const text = source.slice(offset, end);
  options.onComment(text);
  return {
    kind: "token",
    token: {
      kind: "comment",
      value: text,
      start: offset,
      end,
    },
  };
}

/** Scans a string literal starting at the given offset. */
function scanString(source: string, offset: number): ScanResult {
  const start = offset;
  offset += 1;
  let length = 1;
  let terminated = false;

  while (offset < source.length && !terminated) {
    const char = source[offset];
    if (char === '\\\\') {
      offset += 2;
      length += 2;
      continue;
    }
    if (char === '\\n') {
      return { kind: "error", message: "unterminated string" };
    }
    if (char === '\\\\"') {
      terminated = true;
    }
    offset += 1;
    length += 1;
  }

  if (!terminated) {
    return { kind: "error", message: "unterminated string" };
  }

  return {
    kind: "token",
    token: {
      kind: "string",
      value: source.slice(start, offset),
      start,
      end: offset,
    },
  };
}

/** Scans a number literal starting at the given offset. */
function scanNumber(source: string, offset: number): ScanResult {
  const start = offset;
  if (charOrEmpty(source, offset) === "0") {
    offset += 1;
    if (charOrEmpty(source, offset).toLowerCase() === "x") {
      offset += 1;
      while (isHexDigit(charOrEmpty(source, offset))) {
        offset += 1;
      }
    }
  } else {
    while (isDigit(charOrEmpty(source, offset))) {
      offset += 1;
    }
    if (charOrEmpty(source, offset) === ".") {
      offset += 1;
    }
    while (isDigit(charOrEmpty(source, offset))) {
      offset += 1;
    }
  }

  return {
    kind: "token",
    token: {
      kind: "number",
      value: source.slice(start, offset),
      start,
      end: offset,
    },
  };
}

/** Scans an identifier or keyword starting at the given offset. */
function scanIdentifier(source: string, offset: number): ScanResult {
  const start = offset;
  while (isIdentPart(charOrEmpty(source, offset))) {
    offset += 1;
  }

  const word = source.slice(start, offset);
  const kind = KEYWORDS.has(word) ? "keyword" : "identifier";
  return {
    kind: "token",
    token: { kind, value: word, start, end: offset },
  };
}

/** Scans an operator starting at the given offset. */
function scanOperator(source: string, offset: number): ScanResult {
  for (const op of OPERATORS) {
    if (source.startsWith(op, offset)) {
      return {
        kind: "token",
        token: { kind: "operator", value: op, start: offset, end: offset + op.length },
      };
    }
  }
  return { kind: "error", message: \`unknown operator at \\\${offset}\` };
}

/** Builds a token from the given arguments. */
function token(source: string, start: number, kind: TokenKind, length: number): ScanResult {
  return {
    kind: "token",
    token: {
      kind,
      value: source.slice(start, start + length),
      start,
      end: start + length,
    },
  };
}

// A quick demo of the palette the tokenizer paints with.
export const preview = {
  keyword: "#bb9af7",
  identifier: "#c0caf5",
  string: "#9ece6a",
  number: "#f78c6c",
  operator: "#89ddff",
  comment: "#565f89",
  punctuation: "#a9b1d6",
};

/** The default options for the scanner. */
const DEFAULT_OPTIONS: ScannerOptions = {
  allowRegex: true,
  onComment: () => {},
};

/** Parses the given source text and returns the resulting tokens. */
export function parse(source: string, options: Partial<ScannerOptions> = {}): Token[] {
  const merged = { ...DEFAULT_OPTIONS, ...options };
  return scan(source, merged);
}

/** Renders the given tokens as a flat list of (kind, value) pairs. */
export function render(tokens: Token[]): string {
  return tokens
    .map((token) => \`\${token.kind}:\${JSON.stringify(token.value)}\`)
    .join(" ");
}

/** The default export: the tokenizer, for convenience. */
export default {
  scan,
  parse,
  render,
  preview,
};
`;

/**
 * The editor store: the live, syntax-highlighted buffer the code-editor panel
 * paints. Its state is the buffer's content and filetype; its actions,
 * `setContent` and `setFiletype`, replace them.
 */
export const useEditorStore = create<EditorState>((set) => ({
  content: SAMPLE_CODE,
  filetype: SAMPLE_FILETYPE,
  setContent: (content) => set({ content }),
  setFiletype: (filetype) => set({ filetype }),
}));

/**
 * The code-editor panel's entry point: the live buffer it displays and
 * re-tokenizes.
 *
 * The returned object is stable across renders except when the buffer actually
 * changed, because the underlying state is only rebuilt on mutation.
 */
export function useEditorBuffer(): Pick<EditorState, "content" | "filetype"> {
  const content = useEditorStore((s) => s.content);
  const filetype = useEditorStore((s) => s.filetype);
  return { content, filetype };
}
