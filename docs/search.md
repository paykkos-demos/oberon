# File search

The second tab of the [navigation panel](navigation-panel.md): searches the text of all files in the open
folder. It is a basic version of VS Code's search, without replacing.

| File in `src/search/` | Role |
|---|---|
| `SearchView.tsx` | The form, with the results below it |
| `SearchForm.tsx`, `SearchField.tsx`, `IconButton.tsx` | The form, a field with its label, a button with its tooltip |
| `HistoryInput.ts` | The text element of a field, which keeps its undo history in the store |
| `ResultHeader.tsx` | The number of results, and the button that collapses or expands all files |
| `SearchResults.tsx`, `ResultFileRow.tsx`, `MatchRow.tsx` | The list, and its two kinds of rows |
| `search-store.ts` | The options, open details, the active field, hidden and opened results, and the keys |
| `search-result-store.ts` | The results, and their number for the badge on the tab |
| `use-search.ts`, `search-worker.ts` | Starts, stops and runs a search beside the app |
| `search-files.ts` | Searches one file after the other |
| `list-files.ts`, `file-patterns.ts` | Which files are searched |
| `search-expression.ts`, `find-matches.ts` | The query as a regular expression, and its matches in a text |
| `result-rows.ts` | The flat list of rows, and the line with the count |

`src/app/SearchTab.tsx` connects all of this to the stores and the editor. It is apart from `CodeTreeView`,
so that typing does not render the file tree and the editor again.

## The form

- Fields have no frame, because space is short. A dark background (`palette.field`) shows where they are,
  and the label is above them, never inside.
- The three buttons are text that works as an icon: `Aa`, underlined `ab` and `.*`. An image would be less
  sharp in a single row. They move below the field, centered, when the panel is too narrow for both.
- `···` shows the fields for files to include and exclude. It stays colored while a hidden field has text,
  because that still limits the search.
- Tooltips open downwards, over the next rows. OpenTUI draws later elements on top, so each row with buttons has
  a higher `zIndex` than what follows it.
- Each field has its own [undo history](code-editor.md#undo-and-redo) in the search store, also while it is hidden.
- The focus store only knows panels. Which field gets the keys is `activeField` in the search store. A press on a
  field or Tab changes it. The list of results is not focusable, or a click on it would take the keys away.

## The search

- It starts 250 ms after the last change (`SEARCH_DELAY_MS`), and again on Enter. It does not follow
  changes on disk. The old results stay until the first new ones arrive.
- Each search runs in a new worker, and the next one stops it. So a large folder or a regular expression that
  never ends cannot freeze the app. The build lists the worker as a second entry point, and `WORKER_FILE`
  knows its two places.
- There is no `ripgrep` in the apps. The search is plain TypeScript, and takes about 50 ms for this project.
- Open tabs are searched as they are in the editor, with their unsaved changes.
- It stops after 10,000 results (`MAX_MATCHES`). Files over 10 MB, files with zero bytes and symbolic
  links are left out.
- A match never spans lines. If a regular expression is not valid with the `u` flag, it is tried without.

## Which files

`listFiles` leaves out `node_modules`, `bower_components`, everything git ignores, and what the
[file tree](file-tree.md) hides. An ignored file or folder is searched only if a pattern to include contains
its exact name: `node_modules` or `node_modules/react` do, `*.js` does not.

Patterns work as in VS Code. `*.ts` and `src/app` count at any depth, and a folder stands for everything
in it. `./src` starts at the open folder. Commas separate patterns, except inside braces.

## Results

- They are in a store of their own, because the [tab](navigation-panel.md#counts) shows their number too.
- The number of results is below all fields, and wraps in a narrow panel. Open details leave an empty line above it. The line after it is empty except
  for the centered button. `▾▾` collapses all files as long as one is open, and `▸▸` expands them.
- One row for each file, which hides its matches when pressed, and one for each match. The part of a line
  before a match is shortened to 20 characters, so the match is visible.
- A press on a match opens the file in a [peek tab](code-editor.md) with the match selected. It never
  opens a regular tab, not even with a double-click. A file that already has a tab keeps it.
- Only the rows near the visible part are mounted, as in [version control](version-control.md#the-list).
