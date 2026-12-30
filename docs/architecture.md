# Architecture

## Overview

```
src/index.tsx                renderer, signals, shutdown
└── app/App.tsx              active view, File menu
    ├── menus/MenuBar        only on the code-tree view
    ├── welcome/WelcomeView  WelcomeScene, Button
    └── app/CodeTreeView     connects the stores to the panels
        ├── navigation/NavigationPanel ── NavigationTab, file-tree/FileTree ── TreeRow
        ├── app/PanelDivider     the draggable bar between the panels
        ├── editor/CodeEditorPanel ── TabBar, LineNumbers, IndependentScrollEditor
        ├── app/StatusBar        the row below the panels
        └── menus/ContextMenu
```

Code is grouped by feature. A folder holds its components, store, hooks and helpers.

| Folder | Contents |
|---|---|
| `src/app/` | The root, the main view, the bar between the panels, global keys, focus, the active view |
| `src/editor/` | The code editor panel, its tabs and their store |
| `src/navigation/` | The navigation panel on the left, its tabs and their store |
| `src/file-tree/` | The file tree, the tree and selection stores, folder reading |
| `src/highlighting/` | Text to tokens, tokens to styles |
| `src/icons/` | File and tab icons as PNG |
| `src/language/` | The TypeScript language server and finding definitions |
| `src/menus/` | File menu, context menu, folder picker |
| `src/shared/` | Colors, tab colors, layout sizes, the size of a cell, scrollbar geometry, the repaint counter, `useLatest`, asset paths |
| `src/version-control/` | The git branch and the number of changes |
| `src/welcome/` | The welcome screen and its live-drawn scene |

File names say what is inside: `PascalCase.tsx` is a component, `use-*.ts` a hook,
`*-store.ts` a Zustand store, and any other name a set of plain functions.

## State

State that several components share, or that must outlive a component, is in a store.
Hover, drags and timers stay local to the component.

| Store | Holds |
|---|---|
| `app/view-store.ts` | The active view: `welcome` or `code-tree` |
| `app/focus-store.ts` | The focused panel: `navigation` or `editor` |
| `app/navigation-width-store.ts` | The width of the navigation panel that the user chose |
| `navigation/navigation-store.ts` | The active tab of the navigation panel, or none while it is collapsed |
| `file-tree/tree-store.ts` | The root folder, visible entries and open folders |
| `file-tree/selection-store.ts` | Selected rows, the cursor, the anchor for ranges, and a row to scroll to |
| `editor/editor-store.ts` | Open tabs with their text, the active tab, the peek tab, scroll and caret per file, and a position to jump to |
| `menus/menu-bar-store.ts` | Whether the File menu is open, and its highlighted entry |
| `menus/context-menu-store.ts` | The same for the context menu, with its target rows and position |
| `shared/repaint-store.ts` | A counter that makes icons redraw after a resize |

The panels get their data and callbacks as props from `CodeTreeView`. They do not read
the focus, navigation, tree, selection or editor stores, so tests can mount them alone. `MenuBar`
and `ContextMenu` read their own store.

Functions outside React, such as `handleTreeKey`, read a store with `getState()`.

## Focus

One panel has focus. A panel reports any press or wheel through `onSelect`, and
`CodeTreeView` calls `setFocus`. That is the only place focus changes. The panel draws
its state from the `focused` prop, and the editor passes it on to its text element,
which then receives the keys.

Menus are not panels. They sit on a full-screen layer that catches clicks outside the
menu, so opening or closing one does not change focus.

## Panel widths

`PanelDivider` (`src/app/PanelDivider.tsx`) is the one-column bar between the panels. OpenTUI
has no split view, so it is built by hand. At rest it has the color of the background. Under
the pointer and during a drag it takes `surfaceHover`, shows `↔`, and asks the terminal for a
resize pointer, which not every terminal supports.

- The navigation panel starts at column 0, so the pointer's column during a drag is its new width.
  `CodeTreeView` stores it in the navigation width store. OpenTUI keeps sending the drag to the bar
  when the pointer is elsewhere.
- `fitNavigationWidth` in `src/shared/layout.ts` keeps both panels at a minimum width. It also runs
  on every render, so a small terminal narrows the navigation panel without changing the stored width, and
  a larger one brings it back.
- `CodeEditorPanel` gets its width as a prop, because the tabs need it to wrap.
- The bar is not a panel: using it does not change focus. It also prevents the default of a
  press, which would clear the text selection.
- Selecting text or dragging a scrollbar across the bar sends it mouse events too. It only
  reacts to a drag that started on it.

## Git status

`useGitStatus` (`src/version-control/`) gives `CodeTreeView` the current branch and the number of
changed files. The branch goes to `StatusBar`, the row below both panels, and the number to the
[navigation panel](navigation-panel.md#change-count).

- `readGitStatus` gets both from one `git status`. Without a branch, it gives the short id of the
  commit. If the open folder is part of a larger repository, the whole repository counts.
- It runs again 100 ms after a change on disk, and in any case 1 second after the last run.
  `watchFolder` reports the changes, also in folders that are closed in the tree and in `.git`.
  Linux has no watcher for a whole folder tree, so there only the regular run is left.
- git runs beside the app and takes no locks, so it blocks neither the screen nor other git
  commands.

The status bar is not a panel: a click on it does not change the focus. Outside a repository it
stays, but is empty.

## Keyboard

Two `useKeyboard` handlers see each key:

1. `useAppKeys` (`src/app/use-app-keys.ts`) handles the File menu while it is open, then Ctrl+Q, then Enter and Space on
   the welcome screen.
2. `useCodeTreeKeys` (`src/app/use-code-tree-keys.ts`) ignores keys while the File menu
   is open, then handles the context menu, then calls `handleTreeKey` if the navigation
   panel has focus and shows the file tree.

Both menus use `handleMenuKey`.

A handler calls `preventDefault` on a key it used, which keeps the key from the focused
editor.

`useCodeTreeKeys` tests whether the File menu is open, not whether the key was used. Enter
and Escape close the menu in `useAppKeys` first, so the tree then acts on the same key. This is
a known bug.

## Resize

OpenTUI lays out and redraws everything itself, and no component is remounted, so
scroll positions and text survive. Only the icons need help: 100 ms after the last
resize, `useRepaintAfterResize` bumps the repaint counter. See
[Icons and images](icons-and-images.md#redrawing-after-a-resize).

## Shutdown

Ctrl+Q, File → Exit, `SIGINT`, `SIGTERM` and `SIGHUP` all call `shutdown` in
`src/index.tsx`. It unmounts React, destroys the renderer and waits for
`renderer.closed`, so the terminal is restored. Ctrl+C is not a quit key
(`exitOnCtrlC: false`).

## Scrollbars

Every scrolling panel puts its content into `ScrollArea` (`src/shared/ScrollArea.tsx`), so all
scrollbars look and work the same. It places OpenTUI's `ScrollBarRenderable` on the right and below,
with one empty cell at both ends of each bar.

| File in `src/shared/` | Role |
|---|---|
| `ScrollArea.tsx` | The layout and the empty cells |
| `use-bar-options.ts` | Colors, hover and focus |
| `scroll-bar-element.ts` | Size, hit test and the slim horizontal track |
| `scroll-bar.ts` | Colors of the parts, and the size of the thumb |

The panel tells the bars their size and position with `syncBar`, and scrolls its content when they
report a change.

## Colors

`palette` in `src/shared/theme.ts` holds every interface color.

| State | Border | Surface | Text |
|---|---|---|---|
| Focused panel | `highlight` | `surfaceFocus` | `text` |
| Unfocused panel | `borderDim` | `panel` | `textDim` |
| Hovered item | | `surfaceHover` | `text` |

OpenTUI's text element has separate colors for when it has focus. It copies them from the
normal colors only once, when it is created, so `CodeEditorPanel` sets both pairs. Otherwise a
file opened from the tree would keep the unfocused colors when the editor gets focus.

`tabColors` in `src/shared/tab-colors.ts` holds the colors of the tabs in both panels. An active
tab or an open menu keeps its own color while hovered. Scrollbar thumbs and
arrows are `accent` with focus, `textDim` without, and `highlight` under the pointer.
