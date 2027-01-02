# Development

## Commands

| Command | Use |
|---|---|
| `bun install` | Install dependencies |
| `bun audit` | List known security problems in the packages |
| `bun audit fix` | Install the fixes for them, see [Packages](#packages) |
| `bun run start` | Run the app |
| `bun run dev` | Run it and restart on changes |
| `bun run build:terminal` | Build the patched terminal for the standalone apps. Needed once, before `bun run build` |
| `bun run build` | Build the standalone apps, see [Standalone apps](standalone-apps.md) |
| `bun run typecheck` | Check types |
| `bun lint` | Find likely bugs and unused code |
| `bun lint --fix` | Fix the problems that have a safe automatic fix |
| `bun test` | Run all tests |
| `bun test -t "<name>"` | Run the tests whose name matches |

## Packages

`bunfig.toml` only lets Bun add or update to versions that were published at least two
weeks ago, also for the packages that other packages need. Harmful versions are often
found and removed within that time. If the newest version is too young, Bun takes an
older one. Versions that are already in `bun.lock` stay as they are.

Security fixes are the exception: `bun audit` lists known problems, and `bun audit fix`
installs the fixes even if they are younger than two weeks. To take another version early,
exempt exactly that version under `[install]`, and not the whole package:

```toml
minimumReleaseAgeExcludes = ["some-package@1.2.3"]
```

Remove the entry once the version is two weeks old.

## Linting

`bun lint` is Bun's own linter and needs Bun 1.5 or newer. `bunfig.toml` holds its
settings: the default rules, the rules that need type information, and a failing run on
any warning. `bun lint --explain <rule>` describes a rule.

React's `exhaustive-deps` rule wants every value a hook uses in its dependency list. For
a callback that should not restart an effect, pass it through `useLatest`
(`src/shared/use-latest.ts`) and list the ref.

## Tests

| File | Covers |
|---|---|
| `test/code-editor-panel.test.tsx` | Scrolling, scrollbars, tab switches, highlighting |
| `test/undo.test.tsx`, `test/undo-history.test.ts` | Undo and redo per tab, their keys and the Edit menu, how edits are joined |
| `test/indentation.test.tsx` | Tab, Shift+Tab and Enter: the style of a file, lines, selections, folded blocks, the ends of blocks |
| `test/save-files.test.tsx`, `test/save-keys.test.ts` | Saving with the keys and the menu, the marks on tabs, and the questions before overwriting, quitting, closing a tab and opening a folder |
| `test/save-to-disk.test.ts`, `test/file-text.test.ts` | Writing files: changes of other programs, permissions, links, failures, line breaks, files that are not UTF-8 |
| `test/change-of-file.test.ts` | Finding the git change of a path |
| `test/clipboard.test.tsx`, `test/clipboard-keys.test.ts` | Cut, copy and paste in every text field, their keys, and the context menu of texts |
| `test/load-picture.test.ts`, `test/picture-layout.test.ts` | Reading every format except AVIF, which depends on the system, and the sizes of pictures |
| `test/picture-tabs.test.tsx` | Pictures in tabs: zoom, scrolling, SVG as text, renames, dimming |
| `test/drag-scroll.test.tsx` | Scrolling while a selection is dragged past the edge, and keeping the view on a resize |
| `test/navigation-panel.test.tsx` | The tabs: icons, colors, tooltips, the change count, focus, keeping the tree's position |
| `test/git-status.test.ts` | Reading the branch and the changed files, watching a folder |
| `test/search-files.test.ts` | Expressions, file patterns, which files are searched, limits |
| `test/search-view.test.tsx` | The search tab: typing, buttons, fields, opening results, stopping a search |
| `test/agent-connection.test.ts` | Starting and ending opencode, its models, errors. `utils/fake-opencode-server.ts` stands in for it |
| `test/agent-conversation.test.tsx`, `test/question.test.ts` | Sending, stopping, questions, the modals and the reset |
| `test/session-permissions.test.ts` | What the agent has to ask for |
| `test/agent-mode.test.tsx` | The agent tab, choosing a model, the output and the input |
| `test/changes-view.test.tsx` | The list of changed files: groups, live updates, short names, long lists |
| `test/change-tabs.test.tsx`, `test/read-diff.test.ts` | The tabs with changes: opening, copying, going from one to the next, following the disk, and every kind of change |
| `test/modal-keys.test.tsx` | The keys in a modal: moving the focus, pressing, scrolling, disabled buttons, and typing when one comes up |
| `test/rename.test.tsx`, `test/rename-on-disk.test.ts` | The rename modal, tabs and folders that follow, allowed names, and that nothing is replaced |
| `test/new-item.test.tsx`, `test/create-on-disk.test.ts` | The New submenu, the modals for a new file or folder, and that nothing is replaced |
| `test/delete.test.tsx`, `test/trash.test.ts` | The list and the modal for deleting, tabs, failures, and the commands for the trash |
| `test/info-modal.test.tsx`, `test/file-info.test.ts`, `test/contributors.test.ts` | The info modal and its icon, contributors, types, sizes, permissions, adding up folders |
| `test/list-selection.test.ts` | The selection rules, and Cmd or Ctrl per platform |
| `test/mouse-pointer.test.tsx` | The mouse pointer over every kind of element |
| `test/scroll-area.test.tsx` | That the shared scrollbars stay hidden until they are needed |
| `test/status-bar.test.tsx` | The branch below the panels |
| `test/branches.test.ts` | Reading branches, fetching, everything that stands in the way of a switch, the switch, pulling, pushing and deleting, in temporary repositories |
| `test/branch-picker.test.tsx` | The branch picker in the whole app: lists, the disabled button and its reason, deleting, the keyboard, errors above it, and tabs and tree after a switch |
| `test/file-tree.test.tsx` | Scrollbars, hover, sideways scrolling |
| `test/tokenize.test.ts` | Markdown, JSX, HTML, XML, Vue, Svelte, Astro and MDX, and that tokens cover every line exactly |
| `test/tag-names.test.tsx` | Which tags belong together, and highlighting them in the editor |
| `test/brackets.test.tsx` | Which brackets belong together, and highlighting them in the editor |
| `test/folding.test.tsx` | Folding in the editor: marks, caret, selection, edits, undo, jumps, scrolling, tabs |
| `test/find-folds.test.ts`, `test/fold-lines.test.ts` | Which blocks there are, lines and rows, folded blocks after an edit, the keys |
| `test/first-colors.test.tsx` | That no frame shows a file without its colors |
| `test/theme.test.tsx` | The contrast of all colors, also in frames of the whole app |
| `test/token-style.test.ts` | Token to style mapping |
| `test/app.test.tsx` | The whole app: keys, mouse, focus, menus, tabs |
| `test/panel-divider.test.tsx` | Hovering and dragging the borders between the panels, minimum widths |
| `test/stores.test.ts` | Selection, editor and menu stores |
| `test/tree-store.test.ts` | Reading, sorting, watching and hiding files, glob patterns |
| `test/links.test.ts`, `test/editor-links.test.tsx` | Finding, highlighting and opening links |
| `test/find-definition.test.ts` | The real language server: definitions, unsaved text, no package installs |
| `test/component-definitions.test.ts` | The real language server with Vue, Svelte, Astro and MDX files |
| `test/definition-links.test.tsx` | Underlining and opening definitions, jumping to a position |
| `test/suggestions.test.tsx`, `test/rank-suggestions.test.ts` | The list of suggestions: opening, keys, closing, its place, which entries fit |
| `test/find-suggestions.test.ts` | The real language server: suggestions and imports, also in component files |
| `test/name-info.test.tsx` | The info about the name under the pointer: when it opens and closes, its place, scrolling |
| `test/find-info.test.ts` | The real language server: types and doc comments, also in component files |
| `test/doc-text.test.ts` | Doc comments without the signs of Markdown, and wrapping colored text |
| `test/autocomplete.test.tsx` | Suggestions in the whole app |
| `test/go-to-definition.test.tsx` | Go to definition and the info about a name, in the whole app |
| `test/build-targets.test.ts` | That every build target has its native packages, and that the source uses nothing the build leaves out |
| `test/button-icon.test.tsx` | The drawn icons on buttons: their size, dimming, and the characters without pictures |
| `test/icons.test.ts` | Icon choice, that every icon has an image, caching |
| `test/geometry.test.ts` | Scrollbar thumb size and colors, how tabs wrap |
| `test/welcome-folders.test.tsx`, `test/recent-folders.test.ts` | Choosing a folder on the welcome screen, and saving the recent folders |
| `test/welcome.test.tsx` | That the scene keeps moving, fills every window and blends into the background |
| `test/welcome-scene.test.ts` | Drawing the layers, the CRT effect, the size of the frames |
| `test/system-commands.test.ts` | Starting the folder dialog and opening links |
| `test/bundle.test.ts` | Where the apps find their terminal, and its settings |
| `test/app-icon.test.ts` | The sizes in the Mac and Windows icons |

The panel tests mount a real panel in OpenTUI's headless renderer, send mouse and key
input, and check the characters and colors on screen. `test/utils/editor-harness.tsx`
does this for the editor.

Apart from the TypeScript server, tests never start real system programs: `test/utils/fake-commands.ts` replaces them with
scripts. `bun test --coverage` lists lines that no test runs. The headless renderer does
not show how a real terminal draws images, so check image changes by hand.

## Common changes

| To | Change |
|---|---|
| Add an entry to the File or Edit menu | `MENUS` and `MenuItemId` in `src/menus/menu-bar-store.ts`, its key in `src/menus/menu-shortcuts.ts`, `handleMenuItem` in `src/app/App.tsx` |
| Give a context menu entry an effect | `run` in `openRowContextMenu` in `src/file-tree/row-mouse.ts`. Without it, the entry only closes the menu |
| Give a context menu entry a submenu | `children` in `src/menus/context-menu-store.ts`. `run` gets the ids of its entries |
| Add an entry for texts to the Edit and context menus | `TEXT_MENU_ITEMS` in `src/menus/text-menu-items.ts`, its key in `src/shared/clipboard-keys.ts`, `runOn` in `src/app/text-commands.ts` |
| Add a tree key | `src/file-tree/tree-keys.ts` |
| Change what a click on a row does | `src/file-tree/row-mouse.ts` |
| Hide more paths in the tree | `excludeRules` in `src/file-tree/excluded-paths.ts` |
| Add or fill a navigation tab | `src/navigation/navigation-tabs.ts`, `src/icons/navigation-icons.ts`, `NavigationPanel.tsx` |
| Change the navigation panel's first width, or the panels' minimum widths | `src/shared/layout.ts` |
| Change interface colors | `src/shared/theme.ts` |

## Keeping files small

A file has one job and stays under about 150 lines, so a person or a small language
model can read all of it before changing it. When a file outgrows that:

- move calculations and drawing into plain functions,
- move state and effects into a `use-*.ts` hook,
- move a repeated piece of the screen into its own component.

Import from the file that defines a name, without re-exporting it elsewhere.
`src/icons/index.ts` is the one exception.

## Working with OpenTUI

- Read the installed type definitions in `node_modules/@opentui/core` when behavior is
  unclear.
- A custom element must be registered with `extend` before JSX can use it. See the end
  of `IndependentScrollEditor.ts`.
- `renderAfter` hooks can draw into the frame, but children and scrollbox bars may be
  drawn later and cover the result.

Contribution rules are in [AGENTS.md](../AGENTS.md).
