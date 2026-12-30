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

## Opening a folder must be safe

- By default the server runs `npm install` to get types for JavaScript projects. `SETTINGS`
  turns that off, and a test checks it.
- `contentMappers` in a project's `tsconfig.json` can name programs to run. The server
  ignores them unless it is started with `--runExternalCode`. Do not add that.

## Limits

- Only TypeScript and JavaScript, including JSX.
- For packages, the definition is usually in a `.d.ts` file.
- If a name has several definitions, the first one opens.
