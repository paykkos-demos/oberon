# Language server

Definitions come from the language server in TypeScript 7 (`tsc --lsp --stdio`). It is a
native program, so it needs no Node, and it also works in projects without TypeScript.

| File in `src/language/` | Role |
|---|---|
| `find-definition.ts` | Keeps one server for the open folder, and picks a definition from its answer |
| `language-server.ts` | Starts the server, sends it the open tabs, asks and answers |
| `message-reader.ts` | The message format of the Language Server Protocol |
| `server-path.ts` | Finds the program: in `node_modules`, or next to the standalone app |
| `code-files.ts` | Which files it understands |
| `component-files.ts` | The files it does not understand, and which ones to send. See [Component files](#component-files) |
| `generate-vue.ts`, `generate-svelte.ts`, `generate-template.ts` | The TypeScript for Vue, for Svelte, and for Astro and MDX |
| `generated-code.ts`, `code-text.ts` | Where each piece of it comes from, and finding places outside of brackets |
| `path-aliases.ts` | Imports such as `@/Box.vue`, by the `paths` in `tsconfig.json` |
| `text-offsets.ts` | Positions to indexes in the text and back |
| `keywords.ts` | Keywords that get no link |

## How it works

- **Start:** at the first Ctrl over a name in a code file, because the server needs about
  100 MB of memory. It starts again for another folder or after a crash, and stops when
  Oberon quits. Without the program, nothing is underlined.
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
- A `<script>` in Astro has its own names, so it becomes a file of its own.
- The default export of a component has no source, which stands for the start of its file.

**Imports.** The server cannot read component files itself, so `ComponentFiles` also sends those that the open files import. If an answer leads to a file
that imports more of them, such as the `index.ts` of a library, these are added and the question is asked again.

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
