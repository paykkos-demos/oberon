import type { Token } from "ts-syntax-highlighter";

/** Marks the tokens of a regular expression. It does not change their color. */
export const REGEXP_SCOPE = "string.regexp";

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

const markupStyles: ReadonlyArray<readonly [scope: string, style: TokenStyleName]> = [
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

function markupStyleName(token: Token): TokenStyleName | null {
  for (const [prefix, style] of markupStyles) {
    if (token.scopes.some((scope) => scope.startsWith(prefix))) return style;
  }
  return null;
}

export function tokenStyleName(token: Token): TokenStyleName {
  switch (token.type) {
    case "double":
    case "single":
    case "template":
    case "string":
      return "string";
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
    case "component":
      return "type";
    case "constant":
    case "variable":
    case "tag":
    case "attribute":
      return token.type;
    case "text":
    default:
      return markupStyleName(token) ?? "default";
  }
}

export function tokenStyleId(
  token: Token,
  resolve: (styleName: string) => number | null,
): number | null {
  const styleName = tokenStyleName(token);
  const id = resolve(styleName);
  if (id !== null) return id;
  return resolve("default");
}
