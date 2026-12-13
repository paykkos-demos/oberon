/**
 * The syntax theme: maps tree-sitter scope names to the colors the code editor
 * paints tokens with.
 *
 * OpenTUI's `<code>` element highlights source through a tree-sitter client.
 * The client parses the buffer into a tree and asks each node for its scope
 * (e.g. "keyword", "string", "variable.member"); the editor then looks the
 * scope up in a `SyntaxStyle` to pick a color. This module owns that mapping,
 * the same way `theme.ts` owns the UI palette: one place every consumer reads
 * from instead of repeating magic strings.
 *
 * Scope resolution is hierarchical — `variable.member` falls back to `variable`
 * when no exact rule exists — so defining the base scopes below is enough; the
 * dotted variants inherit their color. A handful of variants (keywords,
 * punctuation, tags, attributes) are given their own entries where a distinct
 * shade reads better.
 *
 * The palette is the standard Tokyo Night token scheme, kept in step with the
 * UI palette in `theme.ts` so the editor and the chrome agree on color.
 */
import type { StyleDefinitionInput } from "@opentui/core";

/**
 * The token colors, named by the tree-sitter scope they style. These mirror the
 * canonical Tokyo Night syntax palette.
 */
const token = {
  keyword: "#bb9af7",
  recurring: "#bb9af7",
  string: "#9ece6a",
  number: "#f78c6c",
  constant: "#ff9e64",
  function: "#7aa2f7",
  type: "#2ac3de",
  comment: "#565f89",
  operator: "#89ddff",
  variable: "#c0caf5",
  punctuation: "#a9b1d6",
  tag: "#f7768e",
  attribute: "#e0af68",
  boolean: "#ff9e64",
  constructor: "#7aa2f7",
  property: "#7aa2f7",
  default: "#c0caf5",
} as const;

/**
 * The scope → style table handed to `SyntaxStyle.fromStyles`. Base scopes carry
 * the token color; a few dotted variants get their own shade where it reads
 * better than the inherited base.
 */
export const syntaxStyles: Record<string, StyleDefinitionInput> = {
  // ── Keywords & control flow ──────────────────────────────────────────────
  keyword: { fg: token.keyword },
  "keyword.keyword": { fg: token.keyword },
  "keyword.import": { fg: token.keyword },
  "keyword.export": { fg: token.keyword },
  "keyword.return": { fg: token.keyword },
  "keyword.function": { fg: token.keyword },
  "keyword.operator": { fg: token.operator },
  "keyword.conditional": { fg: token.keyword },
  "keyword.repeat": { fg: token.keyword },
  "keyword.directive": { fg: token.keyword },
  "keyword.modifier": { fg: token.keyword },
  "keyword.type": { fg: token.keyword },
  "keyword.coroutine": { fg: token.keyword },
  "keyword.async": { fg: token.keyword },
  "keyword.await": { fg: token.keyword },
  "keyword.exception": { fg: token.keyword },
  "keyword.debug": { fg: token.keyword },

  // ── Literals ─────────────────────────────────────────────────────────────
  string: { fg: token.string },
  "string.escape": { fg: token.string },
  "string.regexp": { fg: token.string },
  "string.special": { fg: token.string },
  "string.special.url": { fg: token.string },
  "string.special.symbol": { fg: token.string },
  number: { fg: token.number },
  "number.float": { fg: token.number },
  boolean: { fg: token.boolean },
  constant: { fg: token.constant },
  "constant.builtin": { fg: token.constant },
  character: { fg: token.string },
  "character.special": { fg: token.string },
  "character.escape": { fg: token.string },

  // ── Functions, methods & constructors ────────────────────────────────────
  function: { fg: token.function },
  "function.call": { fg: token.function },
  "function.method": { fg: token.function },
  "function.method.call": { fg: token.function },
  "function.builtin": { fg: token.function },
  constructor: { fg: token.constructor },
  "constructor.ts": { fg: token.constructor },

  // ── Types & modules ──────────────────────────────────────────────────────
  type: { fg: token.type },
  "type.builtin": { fg: token.type },
  "type.qualifier": { fg: token.keyword },
  module: { fg: token.type },
  "module.builtin": { fg: token.type },
  namespace: { fg: token.type },

  // ── Variables, properties & attributes ──────────────────────────────────
  variable: { fg: token.variable },
  "variable.other": { fg: token.variable },
  "variable.builtin": { fg: token.constant },
  "variable.parameter": { fg: token.variable },
  "variable.member": { fg: token.variable },
  "variable.language": { fg: token.constant },
  property: { fg: token.property },
  "property.definition": { fg: token.property },
  attribute: { fg: token.attribute },
  "attribute.builtin": { fg: token.attribute },

  // ── Markup (used by markdown) ────────────────────────────────────────────
  "markup.heading": { fg: token.function, bold: true },
  "markup.heading.1": { fg: token.function, bold: true },
  "markup.heading.2": { fg: token.function, bold: true },
  "markup.heading.3": { fg: token.function, bold: true },
  "markup.raw": { fg: token.string },
  "markup.raw.inline": { fg: token.string },
  "markup.italic": { fg: token.variable, italic: true },
  "markup.strong": { fg: token.variable, bold: true },
  "markup.underline": { fg: token.variable, underline: true },
  "markup.strikethrough": { fg: token.variable, strikethrough: true },
  "markup.link": { fg: token.type },
  "markup.link.label": { fg: token.type },
  "markup.link.url": { fg: token.type, underline: true },
  "markup.list": { fg: token.keyword },
  "markup.list.bullet": { fg: token.keyword },
  "markup.quote": { fg: token.comment, italic: true },

  // ── Tags (used by JSX / HTML-ish markup) ────────────────────────────────
  tag: { fg: token.tag },
  "tag.builtin": { fg: token.tag },
  "tag.delimiter": { fg: token.punctuation },

  // ── Comments & documentation ─────────────────────────────────────────────
  comment: { fg: token.comment, italic: true },
  "comment.line": { fg: token.comment, italic: true },
  "comment.block": { fg: token.comment, italic: true },
  "comment.documentation": { fg: token.comment, italic: true },
  "comment.line.documentation": { fg: token.comment, italic: true },
  "comment.block.documentation": { fg: token.comment, italic: true },

  // ── Operators & punctuation ──────────────────────────────────────────────
  operator: { fg: token.operator },
  "operator.variadic": { fg: token.operator },
  punctuation: { fg: token.punctuation },
  "punctuation.delimiter": { fg: token.punctuation },
  "punctuation.bracket": { fg: token.punctuation },
  "punctuation.special": { fg: token.punctuation },
  "punctuation.definition.keyword": { fg: token.keyword },

  // ── Labels, misc & the fallback ──────────────────────────────────────────
  label: { fg: token.keyword },
  "label.cs": { fg: token.keyword },
  emoji: { fg: token.string },
  "none": { fg: token.default },
  default: { fg: token.default },
};