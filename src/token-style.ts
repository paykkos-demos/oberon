/**
 * The bridge between the tokenizer's vocabulary and the style table.
 *
 * `ts-syntax-highlighter` emits coarse `Token.type` values (`double`, `single`,
 * `template`, `string` for strings; `block`, `line`, `comment` for comments;
 * `numeric`, `keyword`, `text`, `punctuation`, `operator`, `function`, …). The style table in `syntax.ts`
 * is keyed by base names (`string`, `comment`, `number`, …). This module owns the
 * mapping between the two vocabularies: it reads a token and returns the style
 * name it should be painted with.
 *
 * For code the mapping is a straight one-to-one translation, because the
 * tokenizer's output is coarse: there is one `Token.type` per kind of token, and
 * the style table has one entry per kind of token. Scopes don't help there: the tokenizer assigns the builtin type `string` and the
 * declaration keyword `const` the same type (`keyword`) and the same scope
 * (`storage.type.ts`), so no rule keyed on `type`/`scopes` can tell them apart.
 *
 * Markdown is the opposite: every token has the type `text`, and only its scope
 * (`markup.heading.markdown`, `markup.bold.markdown`, …) says what it is. Those
 * scopes are translated through `markupStyles`.
 */
import type { Token } from "ts-syntax-highlighter";

/**
 * The style names this module can emit. These are keys into the `syntaxStyles`
 * table in `syntax.ts`; every value below resolves to one of them.
 */
export type TokenStyleName =
  | "keyword"
  | "string"
  | "number"
  | "constant"
  | "function"
  | "type"
  | "comment"
  | "operator"
  | "variable"
  | "punctuation"
  | "tag"
  | "attribute"
  | "markup.heading"
  | "markup.strong"
  | "markup.italic"
  | "markup.strikethrough"
  | "markup.raw"
  | "markup.link"
  | "markup.list"
  | "markup.quote"
  | "default";

/**
 * Markdown scope prefix → style name; the first match wins. Plain prose has no
 * entry and keeps the default style.
 */
const markupStyles: ReadonlyArray<readonly [scope: string, style: TokenStyleName]> = [
  // A `---` line: a rule, or the underline of a heading.
  ["markup.heading.setext", "punctuation"],
  ["markup.heading", "markup.heading"],
  ["markup.bold", "markup.strong"],
  ["markup.italic", "markup.italic"],
  ["markup.strikethrough", "markup.strikethrough"],
  ["markup.inline.raw", "markup.raw"],
  ["markup.fenced_code", "markup.raw"],
  ["markup.list", "markup.list"],
  ["markup.quote", "markup.quote"],
  ["meta.link", "markup.link"],
];

/** The style of a Markdown token, or null when its scopes name no markup. */
function markupStyleName(token: Token): TokenStyleName | null {
  for (const [prefix, style] of markupStyles) {
    if (token.scopes.some((scope) => scope.startsWith(prefix))) return style;
  }
  return null;
}

/**
 * Maps a single token to the style name it should be painted with.
 *
 * The tokenizer's `type` field names the kind of token, and the style table has a
 * matching entry for each kind. A `text` token may still be Markdown markup, which
 * only its scopes show.
 */
export function tokenStyleName(token: Token): TokenStyleName {
  switch (token.type) {
    // Strings: double-quoted, single-quoted, and template literals.
    case "double":
    case "single":
    case "template":
    case "string":
      return "string";
    // Comments: block (`/* … */`) and line (`// …`).
    case "block":
    case "line":
    case "comment":
      return "comment";
    case "numeric":
      return "number";
    case "keyword":
      return "keyword";
    case "function":
      return "function";
    case "operator":
      return "operator";
    case "punctuation":
      return "punctuation";
    // Kinds that only some languages have, such as HTML tags and Python's `None`.
    case "constant":
    case "variable":
    case "tag":
    case "attribute":
      return token.type;
    // Markdown markup, identifiers, and anything the tokenizer could not classify.
    case "text":
    default:
      return markupStyleName(token) ?? "default";
  }
}

/**
 * Resolves a token to the numeric style id the native buffer paints with.
 *
 * The style table is registered on a `SyntaxStyle` by name; this resolves the
 * mapped style name to its numeric id. Unknown names fall back to the table's
 * `default` entry, so a token is never painted with an unregistered id.
 */
export function tokenStyleId(
  token: Token,
  resolve: (styleName: string) => number | null,
): number | null {
  const styleName = tokenStyleName(token);
  const id = resolve(styleName);
  if (id !== null) return id;
  // Fall back to the default style so a token is never left unstyled.
  return resolve("default");
}
