# Development

## Commands

| Command | Use |
|---|---|
| `bun install` | Install dependencies |
| `bun run start` | Run the app |
| `bun run dev` | Run it and restart on changes |
| `bun run typecheck` | Check types |
| `bun test` | Run all tests |
| `bun test -t "<name>"` | Run the tests whose name matches |

## Tests

| File | Covers |
|---|---|
| `test/code-editor-panel.test.tsx` | Scrolling, scrollbars, tab switches, highlighting |
| `test/file-tree-panel.test.tsx` | Scrollbars, hover, sideways scrolling |
| `test/tokenize.test.ts` | Markdown handling, and that tokens cover every line exactly |
| `test/token-style.test.ts` | Token to style mapping |

The panel tests mount a real panel in OpenTUI's headless renderer, send mouse and key
input, and check the characters and colors on screen. `test/utils/editor-harness.tsx`
does this for the editor.

The stores, menus, welcome screen and icons have no tests. The headless renderer does
not show how a real terminal draws images, so check image changes by hand.

## Common changes

| To | Change |
|---|---|
| Add a File menu entry | `MENU_ITEMS` and `MenuItemId` in `src/store/menu-bar.ts`, `handleMenuItem` in `App.tsx`, `activate` in `MenuBar.tsx` |
| Give a context menu entry an effect | `activate` in `src/store/context-menu.ts`, which only closes the menu today |
| Add a tree key | The `switch` in `CodeTreeView.tsx` |
| Hide more paths in the tree | `excludeRules` in `src/config.ts` |
| Change the tree's width | `TREE_PANEL_WIDTH` in `src/layout.ts` |
| Change interface colors | `src/theme.ts` |

## Working with OpenTUI

- Read the installed type definitions in `node_modules/@opentui/core` when behavior is
  unclear.
- A custom element must be registered with `extend` before JSX can use it. See the end
  of `IndependentScrollEditor.ts`.
- `renderAfter` hooks can draw into the frame, but children and scrollbox bars may be
  drawn later and cover the result.

Contribution rules are in [AGENTS.md](../AGENTS.md).
