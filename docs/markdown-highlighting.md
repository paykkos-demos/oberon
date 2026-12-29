# Markdown highlighting

The code editor highlights with `ts-syntax-highlighter`. Code goes straight through
it. Its Markdown grammar needs help, which lives in two places:

- `src/token-style.ts` picks a token's style.
- `src/tokenize.ts` (`tokenizeSource`) produces the tokens. The editor panel calls it
  for every language, and only Markdown takes a different path.

## Styles come from scopes

For code, a token's `type` (`keyword`, `double`, …) decides its style. Every Markdown
token has the type `text`, and only its scope says what it is
(`markup.heading.markdown`). `markupStyles` maps those scopes to the `markup.*` styles
in `src/syntax.ts`.

## What `tokenizeSource` corrects

The highlighter's Markdown grammar matches one line at a time and never looks inside
a code block or a table row.

- **Code blocks.** The body of a fence (three or more backticks or tildes) is
  tokenized in the language named after it. The fence lines keep the `markup.raw`
  style, as does a body with no language or an unknown one. A fence that is never
  closed runs to the end of the file, so a block has its colors while it is typed.
- **Wrapped text.** The lines of a paragraph or list item are joined with spaces
  before they are highlighted, so bold text or inline code can cross a line break.
  Each space replaces one newline, so offsets stay valid and `splitRun` can hand each
  token back to its line. Headings, lists, quotes, tables and rules (`BLOCK_START`)
  always start a new run.
- **Tables.** The grammar takes a whole row as one token. The leading `|` is hidden
  behind a plain character, so the row is matched like text and its cells are
  formatted.

The text of a token always comes from the original line, never from the altered copy.

## Limits

- A fence inside a block quote (`> ` before the backticks) is styled as a quote.
- Pipes and separator rows in a table have the default style.

## Testing

`test/tokenize.test.ts` runs the real highlighter and checks, for every sample, that
the tokens cover each line exactly. `test/token-style.test.ts` covers the styles.
