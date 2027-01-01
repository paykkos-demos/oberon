# Language server

Definitions, [suggestions](#suggestions) and [info about names](#info-about-names) come from the language server in TypeScript 7 (`tsc --lsp --stdio`). It is a
native program, so it needs no Node, and it also works in projects without TypeScript.

| File in `src/language/` | Role |
|---|---|
| `shared-server.ts` | Keeps one server for the open folder |
| `find-definition.ts` | Picks a definition from the answer of the server |
| `find-info.ts` | The type and the doc comment of a name |
| `find-suggestions.ts`, `suggestion.ts` | Asks for suggestions and their imports, and the form they have in Oberon |
| `component-suggestions.ts`, `import-place.ts` | What is different about suggestions in component files, and where their imports go |
| `word-suggestions.ts` | Suggestions for languages without a server |
| `language-server.ts` | Starts the server, sends it the open tabs, asks and answers |
| `message-reader.ts` | The message format of the Language Server Protocol |
| `server-path.ts` | Finds the program: in `node_modules`, or next to the standalone app |
| `code-files.ts` | Which files it understands |
| `component-files.ts` | The files it does not understand, and which ones to send. See [Component files](#component-files) |
| `generate-vue.ts`, `generate-svelte.ts`, `generate-template.ts` | The TypeScript for Vue, for Svelte, and for Astro and MDX |
| `generated-code.ts`, `code-text.ts` | Where each piece of it comes from, and finding places outside of brackets |
| `rune-modules.ts`, `declared-names.ts` | Svelte's runes in `.svelte.ts` files, and the names in a script |
| `frameworks.ts` | Which framework a file is written for, and which packages belong to another one |
| `path-aliases.ts`, `project-config.ts` | Imports such as `@/Box.vue`, by the `paths` in `tsconfig.json`, and reading that file |
| `text-offsets.ts` | Positions to indexes in the text and back |
| `keywords.ts` | Keywords that get no link |

## How it works

- **Start:** at the first Ctrl over a name in a code file, or the first suggestions in one, because the server needs about
  100 MB of memory. It starts again for another folder or after a crash, and stops when
  Oberon quits. Without the program, nothing is underlined
  or suggested.
- **Text:** before each question, `_sync` sends the tabs that changed since the last one, so
  unsaved edits count. The server reads and watches all other files itself.
- **Choice:** the first definition that is not the name itself. The server also links
  keywords such as `return` to the function around them; `isEnclosingKeyword` drops those.
- **Positions** are lines and UTF-16 characters, both from 0, as in JavaScript strings.

## Component files

The server does not understand `.vue`, `.svelte`, `.astro` and `.mdx`. The language servers of these frameworks need Node, and far more memory and
space in the apps. So Oberon turns such a file into TypeScript and sends that under a name that does not exist on the disk: `Box.vue.ts` for
`Box.vue`. Nothing is written. TypeScript itself looks for that name when it reads `import Box from "./Box.vue"`, so imports work in all directions.
If there is already a file with that name, such as `Timer.svelte.ts` next to `Timer.svelte`, the ending is `.tsx`.

**The generated code** only has to lead to the right definitions. It can have type errors, which nobody sees. The scripts are copied. The template
becomes code behind them, with the same scopes:

| In the file | In the generated code |
|---|---|
| `<Box :a="b">`, `<Box a={b}>` | `Box;` and `[b];` |
| `v-for="a in b"`, `{#each b as a}` | `for (const a of __each(b)) {` |
| `{#await a}` … `{:then b}` | `const b = await (a);` |
| `{#snippet a(b)}` | `function a(b) {` |
| `{a && <Box>{b}</Box>}` in Astro and MDX | `[a && [Box, [b], Box]]` |

- `GeneratedCode` remembers where each piece comes from (`copy`), to convert positions in both directions. Code from `add` has no source.
- If an answer leads to generated code without a source, `findDefinition` asks again from there. The names of Vue's props work this way: the template
  gets them with `const { label } = __props`.
- `__value` unwraps a ref in Vue's templates, and `__store` a store such as `$user` in Svelte. They need the types of the installed package.
- Svelte's runes, such as `$state`, and Vue's macros, such as `defineProps`, have their types in the packages. Oberon brings none of its own, so the
  packages have to be installed in the project. `withRunes` adds an import of `svelte` behind the text of `.svelte.ts` and `.svelte.js` files, because
  the server only knows the runes once something imports it.
- A `<script>` in Astro has its own names, so it becomes a file of its own.
- The default export of a component has no source, which stands for the start of its file.

**Imports.** The server cannot read component files itself, so `ComponentFiles` also sends those that the open files import. If an answer leads to a file
that imports more of them, such as the `index.ts` of a library, these are added and the question is asked again.

## Suggestions

`findSuggestions` asks with `textDocument/completion`. See [Code editor](code-editor.md#suggestions) for the list itself.

- An entry can replace more than the word at the caret, such as `.b` by `?.b`. So each has its own `from`.
- The imports of an entry come from `completionItem/resolve`. The server finds them for the place of the question, so that question's texts are sent
  again (`findImports`).
- Names from files that no open file uses are only suggested if the project has a `tsconfig.json` or `jsconfig.json`. Otherwise the server does not know them.
- In a project with several frameworks, the server offers the names of all their packages everywhere. `foreignModules` leaves out imports from packages
  for another framework than that of the file. Their names tell, such as `vue` or `@tanstack/vue-query`.
  - The framework of a file comes from its ending (`.vue`, `.svelte`, `.svelte.ts`) and its imports. For JSX, also from `@jsxImportSource`, and
    without all that from `tsconfig.json`. If nothing tells, everything is offered.
  - Astro and MDX can use all frameworks, so nothing is left out there. Files of the project itself are always offered, whatever they are written for.

In component files:

- The caret is between two characters. `caretToGenerated` therefore also counts the end of a copied piece, where the user types.
- Vue's template gets props without declaring them, and the generated code only names those that it already uses. So Oberon also asks for the
  members of `__props` (`membersAt`), and leaves out names that are only guessed (`guessedNames`), such as the unfinished one at the caret.
- Svelte's stores use `membersAt` too: `__stores` has a member such as `$user` for each declared name that is a store. A `$name` that no script declares is
  copied as it is, because it can be a rune that is still being typed.
- The server calls the component in `Box.vue` `BoxVue`. `withComponentNames` makes it `Box`.
- Behind `<`, only names with a capital letter are suggested.
- `importPlace` is used for a first import: below `<script>` or `---`. Without such a place, nothing that needs an import is suggested.

## Info about names

`findInfo` asks with `textDocument/hover`. The answer is Markdown: a code block with the definition or type, and behind it the doc comment. See
[Code editor](code-editor.md#info-about-names) for the box.

- Only doc comments (`/** */`) count, as in VS Code. The server does not send others.
- The server also answers for some keywords, such as `function`. `isKeywordAt` leaves them out.
- A component from a `.vue`, `.svelte`, `.astro` or `.mdx` file has no useful type in the generated code, so it is shown as `(component) Box`.
- In component files, names with the type `any` show nothing. That usually only means that Oberon does not know the type, such as for `v-slot`.

## Opening a folder must be safe

- By default the server runs `npm install` to get types for JavaScript projects. `SETTINGS`
  turns that off, and a test checks it.
- `contentMappers` in a project's `tsconfig.json` can name programs to run. The server
  ignores them unless it is started with `--runExternalCode`. Do not add that.

## Limits

- TypeScript and JavaScript, including JSX, and the component files above.
- Names of attributes and events of components have no definition, such as `title` in `<Box title="a">`.
- In `v-slot="{ item }"`, `item` has a definition, but its members have none.
- Components that Vue finds without an import, and Nuxt's or other automatic imports, only work if the project has types for them that TypeScript finds.
- An import of a component from a package (`import A from "a/A.svelte"`) leads only to the import.
- `paths` from a package that `tsconfig.json` extends are not used for components.
- For packages, the definition is usually in a `.d.ts` file.
- If a name has several definitions, the first one opens.
- There are no suggestions for the names of tags and attributes in Vue, Svelte, Astro and MDX.
- Components are suggested for import only if an open file already imports them, because the server knows no others.
- Without the packages of a project, such as after a fresh clone, nothing that comes from them has a type or is suggested, also Svelte's runes.
- Svelte's blocks, such as `{#if}` and `{#each}`, are not suggested.
