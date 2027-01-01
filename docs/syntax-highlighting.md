# Syntax highlighting

```
text ── tokenizeSource ──> tokens ── tokenStyleName ──> style name ── syntaxStyles ──> color
        tokenize.ts                  token-style.ts                    syntax-styles.ts
```

The files are in `src/highlighting/`. `ts-syntax-highlighter` finds the tokens. The language comes from the file name
(`languageOfFile` in `languages.ts`), with `text` for unknown files. It adds endings that the library does not know, such as `.svg`, `.svelte`, `.astro` and `.mdx`,
and keeps `tsx` and `jsx` apart from `typescript` and `javascript`.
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

## Tags and template literals

The library does not know JSX, colors a template literal as one string, and loses track of HTML after its first line. So the
scanners in this folder find these parts themselves:

| File | Role |
|---|---|
| `scan-script.ts`, `script-syntax.ts` | JSX tags and template literals in JavaScript and TypeScript |
| `scan-markup.ts`, `scan-attributes.ts`, `markup.ts` | HTML, XML (also SVG), Vue and Svelte, with the code in their attributes and text |
| `scan-template.ts`, `tokenize-template.ts` | Astro and MDX: JSX with other languages around it |
| `embedded-language.ts` | The language of a `<script>` or `<style>` |
| `parts.ts` | Joins the scanners' parts with the library's tokens, and cuts them into lines |
| `tags.ts`, `find-tags.ts` | The tag names and which ones belong together, for the [editor](code-editor.md#tag-names-and-brackets) |

**Scripts.** `ScriptScanner` keeps a stack of where it is: code, a template, a tag, or the children of an element. Everything but
code is replaced with spaces for the library (`blank`), so offsets stay correct. Then its parts are put over the library's
tokens. Quotes without a partner, backticks in strings and comments, and quotes and comment signs in regular expressions are blanked
too, or the library would treat what follows as a string or comment.

It does not parse the code. The text before a `/` or `<` decides whether a regular expression or a tag can start there. `startsTag`
also tells tags from type parameters such as `<T,>` and `<T extends X>`. In plain TypeScript, `<` never starts a tag.

Solid needs nothing of its own: its files are `.jsx` and `.tsx`, and attributes such as `on:click` and `use:focus` are known.

**Markup.** `scanMarkup` finds every part itself. Only the code inside goes through `tokenizeSource` again: scripts, styles, Vue's `{{ }}`
and directives (`:a`, `@a`, `#a`, `v-a`), and Svelte's `{ }`, also inside quotes. `ScriptScanner.endOfCode` finds the end of a `{ }`, so a `}` in a
string does not end it. One without an end, as while typing, ends with its line. `events` lists the same parts for the
[language server](language-server.md#component-files).

**Astro and MDX.** `TemplateScanner` is a `ScriptScanner` that starts in the children of an element instead of in code. So elements and code can
be nested as deep as they like.

- All the code of a file, which is the frontmatter and every `{ }`, goes to the library at once as TypeScript, with the rest blanked.
  A `}` becomes a `;` there, or the `a` in `{a} (b)` would look like a call.
- Astro: elements without a closing tag, comments, `<!doctype>`, and `is:raw`, whose content is only text. Components of
  Svelte, Vue, React and Solid are tags like all others. Their own code is in their own files.
- MDX: imports and exports go on to the first empty line outside of brackets. Code blocks, inline code and escaped characters hold no tags.
  The Markdown between all that is highlighted as Markdown, with the rest blanked. The frontmatter is YAML.

Names of components (`<Foo>`, `<Foo.Bar>`) have the color of types. A closing tag belongs to the nearest open one with its
name, so a missing tag, as in `<li>` lists or while typing, does not spoil the rest.

## Brackets

`findBrackets` in `find-brackets.ts` pairs `()`, `[]` and `{}` for the [editor](code-editor.md#tag-names-and-brackets). It works on the
tokens of any language.

- Brackets in a string, comment, regular expression or inline code only pair with others in the same one. Comments in a row count as one.
  The library has no token for regular expressions, so `tokenizeScript` marks theirs with `REGEXP_SCOPE`.
- The code in the `${ }` of a template literal is on its own, and the text around it goes on behind it.
- A `)` or `]` does not look for its partner outside of the surrounding `{ }`. So a stray one, as in a shell `case`, or a missing one while
  typing, does not spoil the rest.

Where the library takes something for a string that is none, such as the text after an apostrophe in YAML, the brackets follow its mistake.

## Blocks

`findFolds` in `find-folds.ts` finds what can be [folded](code-editor.md#folding). There is at most one block per line. It uses, for every kind of file:

- pairs of brackets and of tags. The line with the closing one stays visible if it starts with it, such as `}` or `</p>`.
- comments of several lines, and several lines with a comment each. Nothing inside of them is a block.
- the indentation, for lines that start no block otherwise. This covers Python, YAML, shell scripts and plain text. Empty lines after a block are not part of it.
- headings and code blocks in Markdown and MDX.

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
