# Navigation panel

The left panel. A column of icon tabs is on its left side, and the content of the active tab on
its right. OpenTUI's tabs show text in a row, so these are built by hand.

| File in `src/navigation/` | Role |
|---|---|
| `NavigationPanel.tsx` | The frame, the tabs and the content |
| `NavigationTab.tsx`, `CountBadge.tsx`, `ActivityBadge.tsx` | One tab, and the signs in its corners |
| `navigation-tabs.ts` | The tabs, their order and names |
| `navigation-store.ts` | The active tab, and the last one |

The tabs are the [file tree](file-tree.md), [file search](search.md), [version control](version-control.md)
and [agent mode](agent-mode.md). No tab can be closed.

## Tabs

- A tab is an icon on a colored area of 8 by 3 cells, without lines around it. The column under
  the tabs keeps the color of an idle tab, also while the panel has focus. The colors come from
  `tabColors` in `src/shared/tab-colors.ts`, which the code editor's tabs use too.
- The picture has the exact shape of the tab in pixels, from `cellSize`, with the icon in its
  middle. OpenTUI places a smaller picture on whole cells only, which puts it off the middle.
- A tab reacts to the press, not the release. A text selection that is dragged out of the editor
  may be released on a tab, and must not switch it.
- The panel's title names the active tab.

## Collapsing

A press on the active tab deselects it: `activeTab` is then null. The panel shrinks to its tabs
(`COLLAPSED_WIDTH`), without a title or content. An empty column replaces the draggable bar beside
it. `lastTab` still names the tab, because agent mode stays on while the panel is collapsed. The width store is not touched, so the next press on any tab brings back the width from before.

## Counts

Two tabs show a number in their upper right corner (`CountBadge.tsx`), up to "99+", and nothing for 0. `CodeTreeView`
passes them as `counts`.

The search tab shows the number of [results](search.md#results) in all files, also of collapsed ones.

The version control tab shows the number of changed files. New files count one by one, ignored ones do not. The number comes from
`useGitStatus`, see [Version control](version-control.md#git-status).

## Agent activity

The agent tab shows in its lower right corner what the agent is doing (`ActivityBadge.tsx`), whichever tab is active:

| Sign | Meaning |
|---|---|
| A blue light that runs back and forth | It works |
| An orange `?` | It waits for a permission or an answer |
| A red `!` | There is no connection to opencode, or the last message failed. It goes away with the next attempt |
| A green `✓` | It finished the last message. It stays until the next message or a reset, and does not appear if the agent was stopped |

`agentActivity` in `src/agent/agent-activity.ts` works it out from the connection and the conversation. The light is
`WorkingLight` in `src/shared/`, which is also above the button of the agent's input. Both read the same clock, so they are at the same place
although their lengths differ.

## Tooltip

`Tooltip` and `useTooltip` are in `src/shared/`, because the buttons of the search use them too.

`useTooltip` shows the tooltip once the pointer has been on a tab for 3 seconds
(`TOOLTIP_DELAY_MS`). A press hides it until the pointer comes back. The rest of
the app is [dimmed](architecture.md#dimming-behind-overlays) meanwhile.

It starts one row above the tab and covers the tab's last column. An empty box on top of the tab
takes the mouse there, or the tooltip would close itself. The tooltip may be wider than the
panel. The panel and the tab column therefore have a `zIndex`, or the content and the code editor
would be drawn over it. Menus have a higher one.

## Content

`CodeTreeView` passes the content of the tabs as `contents`. All of it stays mounted behind the
active tab and in the collapsed panel, with `visible` off, so each tab keeps its scroll position.
The file tree still follows the active tab of the editor there. The keys of a tab only work while it
is shown.

The panel leaves one empty cell on all sides of every content except the top (`CONTENT_MARGIN` in `src/shared/layout.ts`), so the vertical scrollbar does not touch the right side of the frame.
A horizontal scrollbar [lies in the bottom margin](architecture.md#scrollbars), directly on the frame.

A button that has a row of its own is centered in it.

`contents` needs a component for every tab.
