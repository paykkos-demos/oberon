/**
 * The bridge between the tokenizer's vocabulary and the style table.
 *
 * `ts-syntax-highlighter` emits coarse `Token.type` values (`double`, `single`,
 * `template` for strings; `block` and `line` for comments; `numeric`, `keyword`,
 * `text`, `punctuation`, `operator`, `function`). The style table in `syntax.ts`
 * is keyed by base names (`string`, `comment`, `number`, …). This module owns the
 * mapping between the two vocabularies: it reads a token and returns the style
 * name it should be painted with.
 *
 * The mapping is a straight one-to-one translation, because the tokenizer's
 * output is coarse: there is one `Token.type` per kind of token, and the style
 * table has one entry per kind of token. No scope disambiguation is needed, and
 * none is possible: the tokenizer assigns the builtin type `string` and the
 * declaration keyword `const` the same type (`keyword`) and the same scope
 * (`storage.type.ts`), so no rule keyed on `type`/`scopes` can tell them apart.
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
  | "default";

/**
 * Maps a single token to the style name it should be painted with.
 *
 * The tokenizer's `type` field is the only signal: it names the kind of token,
 * and the style table has a matching entry for each kind.
 */
export function tokenStyleName(token: Token): TokenStyleName {
  switch (token.type) {
    // Strings: double-quoted, single-quoted, and template literals.
    case "double":
    case "single":
    case "template":
      return "string";
    // Comments: block (`/* … */`) and line (`// …`).
    case "block":
    case "line":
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
    // Identifiers and anything the tokenizer could not classify.
    case "text":
    default:
      return "default";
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
