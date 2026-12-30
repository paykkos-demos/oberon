# Architecture

## Overview

```
src/index.tsx                renderer, signals, shutdown
└── app/App.tsx              active view, File menu
    ├── menus/MenuBar        only on the code-tree view
    ├── welcome/WelcomeView  WelcomeScene, Button
    └── app/CodeTreeView     connects the stores to the panels
        ├── file-tree/FileTreePanel ── TreeRow
        ├── app/PanelDivider     the draggable bar between the panels
        ├── editor/CodeEditorPanel ── TabBar, LineNumbers, IndependentScrollEditor
        └── menus/ContextMenu
```

Code is grouped by feature. A folder holds its components, store, hooks and helpers.

| Folder | Contents |
|---|---|
| `src/app/` | The root, the main view, the bar between the panels, global keys, focus, the active view |
| `src/editor/` | The code editor panel, its tabs and their store |
| `src/file-tree/` | The file tree panel, the tree and selection stores, folder reading |
| `src/highlighting/` | Text to tokens, tokens to styles |
| `src/icons/` | File icons as PNG |
| `src/language/` | The TypeScript language server and finding definitions |
| `src/menus/` | File menu, context menu, folder picker |
| `src/shared/` | Colors, layout sizes, scrollbar geometry, the repaint counter, `useLatest`, asset paths |
| `src/welcome/` | The welcome screen and its live-drawn scene |

File names say what is inside: `PascalCase.tsx` is a component, `use-*.ts` a hook,
`*-store.ts` a Zustand store, and any other name a set of plain functions.

## State

State that several components share, or that must outlive a component, is in a store.
Hover, drags and timers stay local to the component.

| Store | Holds |
|---|---|
| `app/view-store.ts` | The active view: `welcome` or `code-tree` |
| `app/focus-store.ts` | The focused panel: `tree` or `editor` |
| `app/tree-width-store.ts` | The width of the file tree that the user chose |
| `file-tree/tree-store.ts` | The root folder, visible entries and open folders |
| `file-tree/selection-store.ts` | Selected rows, the cursor, the anchor for ranges, and a row to scroll to |
| `editor/editor-store.ts` | Open tabs with their text, the active tab, the peek tab, scroll and caret per file, and a position to jump to |
| `menus/menu-bar-store.ts` | Whether the File menu is open, and its highlighted entry |
| `menus/context-menu-store.ts` | The same for the context menu, with its target rows and position |
| `shared/repaint-store.ts` | A counter that makes icons redraw after a resize |

The panels get their data and callbacks as props from `CodeTreeView`. They do not read
the focus, tree, selection or editor stores, so tests can mount them alone. `MenuBar`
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

- The tree starts at column 0, so the pointer's column during a drag is the new tree width.
  `CodeTreeView` stores it in the tree width store. OpenTUI keeps sending the drag to the bar
  when the pointer is elsewhere.
- `fitTreeWidth` in `src/shared/layout.ts` keeps both panels at a minimum width. It also runs
  on every render, so a small terminal narrows the tree without changing the stored width, and
  a larger one brings it back.
- `CodeEditorPanel` gets its width as a prop, because the tabs need it to wrap.
- The bar is not a panel: using it does not change focus. It also prevents the default of a
  press, which would clear the text selection.
- Selecting text or dragging a scrollbar across the bar sends it mouse events too. It only
  reacts to a drag that started on it.

## Keyboard

Two `useKeyboard` handlers see each key:

1. `useAppKeys` (`src/app/use-app-keys.ts`) handles the File menu while it is open, then Ctrl+Q, then Enter and Space on
   the welcome screen.
2. `useCodeTreeKeys` (`src/app/use-code-tree-keys.ts`) ignores keys while the File menu
   is open, then handles the context menu, then calls `handleTreeKey` if the tree has
   focus.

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

An active tab or an open menu keeps its own color while hovered. Scrollbar thumbs and
arrows are `accent` with focus, `textDim` without, and `highlight` under the pointer.
