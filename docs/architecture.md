# Architecture

## Overview

```
src/index.tsx            renderer, signals, shutdown
└── App.tsx              active view, File menu, global keys
    ├── MenuBar          only on the code-tree view
    ├── WelcomeView      FramePlayer, Button
    └── CodeTreeView     connects the stores to the panels, tree keys
        ├── FileTreePanel
        ├── CodeEditorPanel
        │   └── TabBar
        └── ContextMenu
```

| Path | Contents |
|---|---|
| `src/components/views/` | The two screens |
| `src/components/ui-elements/` | Panels, menus, tabs, buttons, the custom editor element |
| `src/store/` | Shared state, one Zustand store per concern |
| `src/utils/` | Icons, folder picker, glob matching, image levels, store adapters |
| `src/config.ts` | Which paths the tree hides |
| `src/theme.ts`, `src/syntax.ts` | Interface colors and token colors |
| `src/tokenize.ts`, `src/token-style.ts` | Text to tokens, tokens to styles |
| `src/layout.ts` | The tree's width and the gap between the panels |

## State

State that several components share, or that must outlive a component, is in a store.
Hover, drags and timers stay local to the component.

| Store | Holds |
|---|---|
| `view.ts` | The active view: `welcome` or `code-tree` |
| `focus.ts` | The focused panel: `tree` or `editor` |
| `tree.ts` | The root folder, visible entries and open folders |
| `selection.ts` | Selected rows, the cursor, and the anchor for ranges |
| `editor.ts` | Open tabs with their text, the active tab, and scroll and caret per file |
| `menu-bar.ts` | Whether the File menu is open, and its highlighted entry |
| `context-menu.ts` | The same for the context menu, with its target rows and position |
| `repaint.ts` | A counter that makes icons redraw after a resize |

The panels get their data and callbacks as props from `CodeTreeView`. They do not read
the focus, tree, selection or editor stores, so tests can mount them alone. `MenuBar`
and `ContextMenu` read their own store.

`src/utils/fs-tree.ts` and `src/utils/repaint.ts` only re-export store functions.

## Focus

One panel has focus. A panel reports any press or wheel through `onSelect`, and
`CodeTreeView` calls `setFocus`. That is the only place focus changes. The panel draws
its state from the `focused` prop, and the editor passes it on to its text element,
which then receives the keys.

Menus are not panels. They sit on a full-screen layer that catches clicks outside the
menu, so opening or closing one does not change focus.

## Keyboard

Two `useKeyboard` handlers see each key:

1. `App` handles the File menu while it is open, then Ctrl+Q, then Enter and Space on
   the welcome screen.
2. `CodeTreeView` ignores keys while the File menu is open, then handles the context
   menu, then the tree's keys if the tree has focus.

A handler calls `preventDefault` on a key it used, which keeps the key from the focused
editor.

`CodeTreeView` tests whether the File menu is open, not whether the key was used. Enter
and Escape close the menu in `App` first, so the tree then acts on the same key. This is
a known bug.

## Resize

OpenTUI lays out and redraws everything itself, and no component is remounted, so
scroll positions and text survive. Only the icons need help: 100 ms after the last
resize, `CodeTreeView` bumps the repaint counter. See
[Icons and images](icons-and-images.md#redrawing-after-a-resize).

## Shutdown

Ctrl+Q, File → Exit, `SIGINT`, `SIGTERM` and `SIGHUP` all call `shutdown` in
`src/index.tsx`. It unmounts React, destroys the renderer and waits for
`renderer.closed`, so the terminal is restored. Ctrl+C is not a quit key
(`exitOnCtrlC: false`).

## Colors

`palette` in `src/theme.ts` holds every interface color.

| State | Border | Surface | Text |
|---|---|---|---|
| Focused panel | `highlight` | `surfaceFocus` | `text` |
| Unfocused panel | `borderDim` | `panel` | `textDim` |
| Hovered item | | `surfaceHover` | `text` |

An active tab or an open menu keeps its own color while hovered. Scrollbar thumbs and
arrows are `accent` with focus, `textDim` without, and `highlight` under the pointer.
