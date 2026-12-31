# Syntax highlighting

```
text ── tokenizeSource ──> tokens ── tokenStyleName ──> style name ── syntaxStyles ──> color
        tokenize.ts                  token-style.ts                    syntax-styles.ts
```

The files are in `src/highlighting/`. `ts-syntax-highlighter` finds the tokens. The language comes from the file name
(`readTab` in `src/editor/editor-tab.ts`), with `text` for unknown files.
`src/editor/highlight-painter.ts` paints each token onto the text.
`coloredText` in `colored-text.ts` gives the same colors to text outside the editor, such as the
[answers of the agent](agent-mode.md#conversation).

Token offsets count UTF-16 units and highlights count screen columns, so the painter
converts them with `measureText`. That keeps lines with wide characters aligned.

## Styles

For code, the token's `type` selects the style. For Markdown, every token has the type
`text`, so `markupStyles` looks at the token's scopes instead. A token without a match
is painted in the default color.

To change a color, edit `src/highlighting/syntax-styles.ts`. To style a new kind of token, add its type or
scope to `src/highlighting/token-style.ts`.

## Template literals

The library colors a template literal in JavaScript or TypeScript as one string, and can lose
track after one with several lines. `tokenizeScript` (`tokenize-script.ts`) works around that:

1. `findTemplates` (`find-templates.ts`) finds the text of every template and each `${` and
   `}`. It follows nested templates and skips strings, comments and regular expressions.
2. These parts are replaced with spaces, so the library only sees code and offsets stay
   correct. So are backticks in strings, comments and regular expressions, and a quote without
   a partner on its line (`don't` in JSX text). The library would treat the lines after them as a
   string.
3. The parts are put back between the library's tokens: text as `template`, the delimiters as
   `operator`.

`findTemplates` does not parse the code. It guesses from the text before a `/` whether a
regular expression starts there. A single backtick in the text of a JSX element starts a
template, so the rest of the file gets the wrong colors.

## Markdown

The library's Markdown grammar reads one line at a time and does not look inside code
blocks or table rows. `tokenizeSource` handles these before and after calling it:

- **Code blocks** are highlighted in the language named after the opening fence. With
  no language, or an unknown one, the block has one color. A block without a closing
  fence runs to the end of the file.
- **Wrapped paragraphs and list items** are joined with spaces before highlighting, so
  bold text and inline code can cross a line break. A space replaces each newline, so
  offsets stay correct, and `splitRun` divides the tokens between the lines again.
- **Table rows** have their leading `|` replaced for the grammar only, so the text in
  the cells is formatted.

Web and mail addresses are painted separately, see
[Links](code-editor.md#links).

A code block inside a quote is not recognized and gets the quote's color.
