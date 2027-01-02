# Architecture

## Overview

```
src/index.tsx                renderer, signals, shutdown
└── app/App.tsx              active view, menu entries
    ├── menus/MenuBar        only on the code-tree view
    ├── app/WelcomeArea ── welcome/WelcomeView ── WelcomeScene, FolderRow, Button    chooses the folder
    ├── app/Modals           the open modal, such as file-tree/RenameModal or app/UnsavedModal
    ├── menus/ContextMenu    above the modals, for their text fields
    └── app/CodeTreeView     connects the stores to the panels
        ├── navigation/NavigationPanel ── NavigationTab
        │   ├── file-tree/FileTree ── TreeRow
        │   ├── app/SearchTab ── search/SearchView ── SearchForm, ResultHeader, SearchResults
        │   ├── version-control/ChangesView ── GroupRow, FileRow
        │   └── app/AgentTab ── agent/ConnectionView ── ModelField
        ├── shared/PanelDivider  the borders between the panels, for dragging
        ├── app/EditorArea ── editor/CodeEditorPanel ── TabBar, LineNumbers, IndependentScrollEditor, SuggestionList, TabPicture ── pictures/PictureView, TabChanges ── changes/ChangeView
        ├── app/AgentArea ── agent/AgenticView ── Output, PanelDivider, PromptInput    instead of the editor in agent mode
        ├── app/StatusBar        the row below the panels
        └── agent/ModelMenu
```

Code is grouped by feature. A folder holds its components, store, hooks and helpers.

| Folder | Contents |
|---|---|
| `src/agent/` | Agent mode: the connection to opencode, the models, the output and the input |
| `src/app/` | The root, the main view, global keys, focus, the active view |
| `src/changes/` | The [changes of a file](changes.md) in the tabs of the code editor |
| `src/editor/` | The code editor panel, its tabs and their store |
| `src/navigation/` | The navigation panel on the left, its tabs and their store |
| `src/file-tree/` | The file tree, the tree and selection stores, folder reading |
| `src/highlighting/` | Text to tokens, tokens to styles |
| `src/icons/` | File and tab icons as PNG |
| `src/language/` | The TypeScript language server, definitions and suggestions |
| `src/menus/` | Menu bar with the File and Edit menus, context menu, folder picker |
| `src/pictures/` | [Pictures](pictures.md) in the tabs of the code editor |
| `src/search/` | The file search: its form, the search itself and the results |
| `src/shared/` | Colors, the button, the text field, tab colors, file patterns, tooltips, layout sizes, the size of a cell, scrollbar geometry, the repaint counter, `useLatest`, asset paths |
| `src/version-control/` | The git status, and the list of changed files |
| `src/welcome/` | The [welcome screen](welcome-screen.md), its live-drawn scene and the recent folders |

File names say what is inside: `PascalCase.tsx` is a component, `use-*.ts` a hook,
`*-store.ts` a Zustand store, and any other name a set of plain functions.

## State

State that several components share, or that must outlive a component, is in a store.
Hover, drags and timers stay local to the component.

| Store | Holds |
|---|---|
| `app/view-store.ts` | The active view: `welcome` or `code-tree` |
| `app/focus-store.ts` | The focused panel: `navigation`, `editor`, `agent-output` or `agent-input` |
| `app/navigation-width-store.ts` | The width of the navigation panel that the user chose |
| `navigation/navigation-store.ts` | The active tab of the navigation panel, or none while it is collapsed, and the last one |
| `agent/agent-store.ts` | The connection to opencode, its models and the chosen one |
| `agent/conversation-store.ts` | The output, whether the agent works, and the session |
| `agent/prompt-store.ts` | The text in the agent's input, its undo history, and a text that undo or redo brought back |
| `agent/input-height-store.ts` | The height of the agent's input that the user chose |
| `agent/model-menu-store.ts` | Whether the list of models is open, where, and its highlighted entry |
| `file-tree/tree-store.ts` | The root folder, visible entries and open folders. Empty until a folder is opened |
| `file-tree/selection-store.ts` | Selected rows, the cursor, the anchor for ranges, and a row to scroll to |
| `file-tree/rename-store.ts` | The item to rename, the new name with its undo history, and why the last try failed |
| `file-tree/new-item-store.ts` | The same for a new file or folder, and the folder it will be in |
| `file-tree/delete-store.ts` | The items to delete, the list of everything in them, and why the last try failed |
| `file-tree/info-store.ts` | The item whose details are shown, the details, and the sum of a folder so far |
| `search/search-store.ts` | What is searched for, the undo history of each field, the active field, and which results are hidden |
| `version-control/change-selection.ts` | The selection in the list of changed files |
| `version-control/branch-picker-store.ts` | Whether the branch picker is open, its branches, the selected one, and what it is doing |
| `version-control/change-groups-store.ts` | Which groups of changed files are collapsed |
| `editor/editor-store.ts` | Open tabs with their text, the text on disk, the undo history, the zoom of a picture and the changes of a file, the active tab, the peek tab, scroll and caret per file, a position to jump to, and a text that undo or redo brought back |
| `editor/unsaved-store.ts` | The files with unsaved changes that the user is asked about, and what comes after the answer |
| `editor/conflict-store.ts` | The files that another program has changed, before they are saved over |
| `shared/modal-store.ts` | How many modals are open, and the text field of the open one |
| `shared/error-store.ts` | The error shown in a modal |
| `shared/surface-context.ts` | The color behind the content of a panel, for pictures in it |
| `shared/overlay-store.ts` | The open menus and tooltips, see [Dimming](#dimming-behind-overlays) |
| `menus/menu-bar-store.ts` | Whether a menu of the menu bar is open, which one, and its highlighted entry |
| `menus/context-menu-store.ts` | The same for the context menu, with its target rows and position, and its open submenu |
| `shared/repaint-store.ts` | A counter that makes icons redraw after a resize |

The panels get their data and callbacks as props from `CodeTreeView`, `EditorArea`, `SearchTab`, `AgentTab` and `AgentArea`. Only `OutputEntry` and `PromptInput` call their stores themselves, so that a change draws nothing else again. They do not read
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

## The margin around the app

`App` leaves one empty row and column on all sides of everything (`APP_MARGIN` in `src/shared/app-area.ts`).
Only the scene of the welcome screen covers it too.

- Use `useAppArea` for the size of the app, not `useTerminalDimensions`, which includes the margin.
- Mouse events and `screenX`/`screenY` count from the corner of the window. Subtract `margin` from them before placing something
  inside the app, as the menus and the borders between the panels do.
- `useAppArea` gets the margin from a React context. Without `App` around it, as in most tests, a view has no margin.
- `Backdrop` is the layer below a menu that takes the clicks beside it. It covers the margin too.
- Tests that mount `App` use `createAppRenderer` of `test/utils/app-renderer.ts`, whose positions start inside the margin.

## Panel heights

The text of a panel must never decide its height, or the panel grows over the status bar. This is easy to miss, because
**OpenTUI sets `flexShrink` to 0 when a new number is set as the `width` or `height` of a box**. The layout looks right until the
first resize.

- Every box between the main view and a scrolling text needs `flexGrow={1}`, `flexBasis={0}` and `minHeight={0}`, so that it
  never has to shrink.
- A panel whose height changes and that has to shrink in a low window gets the height as its `flexBasis`, as in `AgentPanel`.
- `test/layout-height.test.tsx` checks all panels.

## Panel sizes

The panels touch each other, without a gap. Where two of them meet, their borders are the place to drag. `PanelDivider` (`src/shared/PanelDivider.tsx`) lies over both borders, two cells
thick, and takes no space in the layout. The vertical one is between the navigation panel and the right side, the horizontal one between the
[output and the input](agent-mode.md#output-and-input) of the agent. OpenTUI has no split view, so it is built by hand. At rest it is invisible. Under the pointer and during a drag it
has a see-through color, so the borders light up. The [pointer](#mouse-pointer) is that for resizing.

- A drag can start on either border. `PanelDivider` remembers where, so the panels do not jump, and reports the first column or row of the second panel.
- The navigation panel starts at the left edge of the app, so the column of the right side inside the margin is its new width during a drag.
  `CodeTreeView` stores it in the navigation width store. OpenTUI keeps sending the drag to the divider
  when the pointer is elsewhere.
- `fitNavigationWidth` in `src/shared/layout.ts` keeps both panels at a minimum width. It also runs
  on every render, so a small terminal narrows the navigation panel without changing the stored width, and
  a larger one brings it back.
- `CodeEditorPanel` gets its width as a prop, like `AgenticView`, because the tabs need it to wrap.
- OpenTUI sends the end of a drag to the divider and also to what is below the pointer, which would focus that panel. During a drag, an invisible box over the
  whole window takes it.
- The divider is not a panel: using it, also with a click on these borders, does not change focus. It also prevents the default of a
  press, which would clear the text selection.
- Selecting text or dragging a scrollbar across the borders sends it mouse events too. It only
  reacts to a drag that started on it.

## Status bar

`StatusBar` is the row below both panels. It shows the branch from
[`useGitStatus`](version-control.md#git-status). A click on the branch opens the [branch picker](version-control.md#branch-picker). The bar is not a panel: a click on it does not change the
focus. Outside a repository it shows the open folder and "no git repository" instead, or "git error" if git [failed](version-control.md#git-status). The path is shortened if it does not fit.
Until git has answered (`isRead`), the bar is empty, so that the text does not flash when a folder opens.

## Mouse pointer

| Pointer | Where |
|---|---|
| Hand (`handPointer`) | Everything that can be clicked: buttons, tabs, menus and their entries, ▸ and ▾, scrollbar thumbs and arrows |
| Resize (`sidewaysResizePointer`, `upDownResizePointer`) | The borders where two panels meet |
| Text (`textPointer`) | The text and the line numbers of the code editor, and all other text fields |
| Arrow | Everything else, also the rows of files and folders, and the track of a scrollbar |

An element gets its pointer from a ref of `src/shared/mouse-pointer.ts`, which also counts for
everything inside it. `useMousePointer` in `App` looks at the element under each mouse move. During a
drag there are no such moves, so the pointer stays as it was. A menu's click-catching layer has no
pointer of its own, so nothing behind an open menu looks clickable.

The pointer is set with the `OSC 22` sequence. Ghostty and kitty know the names OpenTUI sends. iTerm2
only knows the older X11 names, so `src/app/show-pointer.ts` writes those itself. `write-between-frames.ts` waits for
`renderer.idle()`, because a sequence in the middle of a frame would break the frame. The
[bundled terminal](standalone-apps.md#the-mouse-pointer) is patched to know both.

## Modals

`Modal` in `src/shared/` asks something that has to be answered first: a label, a text and buttons. It is an overlay, so the
rest is dimmed, but only its buttons close it. A disabled button does nothing. `Checkbox` in
`src/shared/` is a box to tick, for a choice that goes with a button, and `FoldRow` the title of a part that opens.

- Its outer box covers the window and takes every click.
- While `isModalOpen`, the key handlers give all keys except the one that quits to the modal. Pasted text is dropped.
- `ModalTextField` is a text field for modals, with one line. While it has the focus, it gets the other keys and pasted text, also undo and the clipboard. It has the context menu of texts.
- `Modals` in `src/app/` decides which one is shown, never more than one, except for the [branch picker](version-control.md#branch-picker): it stays below the others, and gets `isCovered`, which dims it too. `Modals` closes open menus, because a modal can come up at any time.
- The question about [unsaved changes](code-editor.md#leaving-unsaved-files) goes before all others, because quitting works while another modal is open.
- For an error that the user should know about, call `showError` of `src/shared/error-store.ts`. The modal has only an OK button, and lists the files in `paths`.

### Keys in a modal

| Key | What it does |
|---|---|
| Tab, Shift+Tab | Go to the next or previous element, in a circle |
| Arrow keys | The same, but only up to the first and last one. Up and Down scroll a list (`PathList`) instead, if there is one that does not fit |
| Enter, Space | Press the focused element. From a text field or a list of branches, Enter presses the button that `isDefault`. In a text with several lines (`isMultiline`), only Shift+Enter does |
| Escape | Press the button that `isCancel` |

- `useModalStop` (`src/shared/modal-focus.ts`) makes an element reachable, and says whether it has the focus. Each modal has a store for that, so the branch picker keeps its
  focus while another modal is above it. The order is that on the screen, with the buttons inside a list right after the list. A disabled stop is skipped. The focus is orange, as in the panels. This is not the focus of the focus store.
- `useAppKeys` calls `handleModalKey` (`src/shared/modal-keys.ts`) for the top modal.
- The button that `isDefault` has the focus at first. It is the one the user most likely wants, but never one that loses something for good:

| Modal | Preselected | Why |
|---|---|---|
| Delete files | Delete | The trash keeps them |
| Unsaved changes | Save | Nothing is lost |
| New file, rename | The text field, and Enter creates or renames | |
| Branches | The local branches, and Enter switches | |
| Commit | The message. Enter starts a new line, and Shift+Enter commits | |
| Changed on disk, push or delete a branch, revert changes, reset the session | Abort or No | The other button cannot be undone |
| Permission | Deny | Allow can run anything |

- While the preselected button is disabled, such as during the reading of folders, Enter does nothing. The focus does not go to another button, or it would change under the finger of the user.
- A held key that repeats presses nothing, in terminals that report it.
- A modal that comes up by itself, for a permission or an error, has `waitsForQuiet`: it drops all keys until none was pressed for half a second (`quiet-keys.ts`).
  Otherwise, somebody who is typing in the editor would answer it with a space.

## Dimming behind overlays

While a menu or a tooltip is open, everything else is drawn at 75% brightness
(`BACKDROP_BRIGHTNESS` in `src/shared/theme.ts`).

- An overlay calls `useOverlay` and gives the ref to its outer box. That adds the box to the overlay
  store for as long as it is mounted. New overlays only have to do the same.
- `useDimming` (`src/app/use-dimming.ts`) runs a color filter over each finished frame and leaves out
  the cells of the overlays. No component has to know about it.
- The filter does not reach images. `iconPng` draws darker icons instead, `WelcomeScene` darker frames, `PictureImage` a darker picture, and `useRepaintToken` renders
  their components again.
- The same step hides the caret, unless it is in the overlay that was opened last, such as the text field of a modal. The terminal
  draws it above everything, so it would shine through a menu.
- The list of [suggestions](code-editor.md#suggestions) in the code editor is no overlay, because typing goes on while it is open.
  Neither is the [info about a name](code-editor.md#info-about-names).
- A translucent box over the app does not work: it erases the images below it.

## Keyboard

Two `useKeyboard` handlers see each key:

1. `useAppKeys` (`src/app/use-app-keys.ts`) handles the keys of the menu bar's
   entries (`menuItemForKey`), then its open menu, where Left and Right go to the menu beside it. The
   [welcome screen](welcome-screen.md#choosing-a-folder) has a handler of its own in `WelcomeArea`.
2. `useCodeTreeKeys` (`src/app/use-code-tree-keys.ts`) ignores keys while a menu of the menu bar
   is open, then handles the context menu or the list of models. If the navigation panel has focus, it then calls
   `handleTreeKey`, `handleSearchKey` or `handleChangeKey`, depending on the tab. Other keys go to the
   active search field.

All menus use `handleMenuKey` and `MenuRow`, the first two also `MenuList`. `MenuScroll` in `src/shared/` scrolls a long list, and the suggestions use it too. An entry's `keys` text is shown in a column at the right.
Only name keys that work. The keys of the menu bar's entries work with a menu open or closed, but all except Exit wait
while the context menu or the list of models is open.

A handler calls `preventDefault` on a key it used, which keeps the key from the focused
editor.

`useCodeTreeKeys` tests whether a menu of the menu bar is open, not whether the key was used. Enter
and Escape close the menu in `useAppKeys` first, so the tree then acts on the same key. This is
a known bug.

### Submenus

An entry of the context menu with `children` has a submenu, such as New in the file tree, and shows ▸ instead of a key. It never
closes the menu. The other menus have no submenus.

- The pointer opens it, without highlighting anything in it. Right and Enter open it with its first entry highlighted, and Left closes it.
  Escape closes the whole menu.
- While `submenuIndex` in the store is null, Up and Down still move in the menu itself.
- On its way to the submenu, the pointer can cross other entries. `ContextMenu` therefore waits a moment before one of them closes it.
- `submenuPosition` puts it on the right of the menu, or on the left if there is no space.

### Cmd and Ctrl

`src/shared/primary-modifier.ts` decides which key counts: Cmd on macOS, Ctrl elsewhere. Do not read
`modifiers.ctrl` or `key.ctrl` anywhere else. Terminals make Cmd difficult:

- **Mouse events have no field for Cmd.** iTerm2 reports it as Alt, which it never uses for Option.
  Elsewhere, `useCommandKey` takes it from the keyboard, if the terminal reports the key on its own.
  The [bundled terminal](standalone-apps.md#the-bundled-terminal) does.
- **Most terminals keep keys with Cmd.** Cmd+W closes their tab or window, which sends `SIGHUP`, so
  Oberon quits that way too. iTerm2 opens its profiles with Cmd+O.
  The bundled terminal sends both to Oberon. `primaryKeyName` returns the modifier that a menu should name:
  Cmd in the bundled terminal, Ctrl in others.
- For these reasons, Ctrl also works on macOS for clicks and for selecting everything. It does not
  quit there, because Ctrl+W deletes a word.

### Undo and redo keys

| | macOS | Linux, Windows |
|---|---|---|
| Undo | Cmd+Z | Ctrl+Z |
| Redo | Shift+Cmd+Z | Ctrl+Y, Ctrl+Shift+Z |

These are the defaults of VS Code. `src/shared/undo-keys.ts` holds them.

- On macOS, the keys with Ctrl work too, because most terminals there keep Cmd+Z. The menu then names Ctrl+Z and Ctrl+Shift+Z.
- Terminals without the kitty keyboard protocol send the same for Ctrl+Shift+Z and Ctrl+Z, so it undoes there. Ctrl+Y always works.
- The keys and the menu entries do the same. `stepHistory` in `src/app/undo.ts` chooses the text: the field of an open modal, the agent's input in agent mode,
  a search field while it gets the keys, and otherwise the active tab, also while the file tree has the focus.

### Save keys

| | macOS | Linux | Windows |
|---|---|---|---|
| Save | Cmd+S | Ctrl+S | Ctrl+S |
| Save All | Option+Cmd+S | | Ctrl+K S |

These are the defaults of VS Code, which has no key for Save All on Linux. `src/shared/save-keys.ts` holds them. On macOS, the keys with Ctrl work
too, for the same reason as [undo](#undo-and-redo-keys).

- They work wherever the focus is, and save the active tab also while agent mode hides it. An open menu or modal blocks them.
- Ctrl+S once stopped the output of terminals. OpenTUI turns that off, so the key arrives.
- `createSaveAllChord` handles the two keys of Windows. After Ctrl+K, the next key does nothing else.

### Clipboard keys

| | macOS | Linux | Windows |
|---|---|---|---|
| Cut | Cmd+X | Ctrl+X | Ctrl+X, Shift+Delete |
| Copy | Cmd+C | Ctrl+C | Ctrl+C, Ctrl+Insert |
| Paste | Cmd+V | Ctrl+V, Shift+Insert | Ctrl+V, Shift+Insert |
| Select all | Cmd+A | Ctrl+A | Ctrl+A |

These are the defaults of VS Code. `textCommandForKey` in `src/shared/clipboard-keys.ts` holds them. On macOS, the keys with Ctrl work
too, for the same reason as [undo](#undo-and-redo-keys). So Ctrl+A no longer goes to the start of the line there.

- `runTextCommand` in `src/app/text-commands.ts` finds the text that has the focus, by the focus store or the open modal, and the `id` of its element. Unlike undo,
  it does nothing while a list has the focus, such as the file tree. Such a key goes on to the list, where Ctrl+A selects all rows.
- In the agent's output, only Copy works, on a selection. `selectedOutput` leaves out what a drag selected in other panels.
- `useTextMenu` opens the context menu for a right-click on any `HistoryElement`, so new text fields have it too. It leaves out entries
  that would do nothing. Files and folders keep their own menu.
- A terminal can also handle its paste key itself and send the text. Text elements treat both the same (`handlePaste`).
- On a text that `isReadOnly`, such as the [changes of a file](changes.md), only Copy and Select All work.
- OpenTUI clears the text selection at any press outside of texts. Everything in a menu uses `keepSelection` against that.

## Clipboard

`src/shared/clipboard.ts` is the only access to the clipboard. `src/index.tsx` sets the one of the system, which OpenTUI
reads and writes without other programs. Before that, and in tests, the text stays in Oberon (`memoryClipboard`), so **tests never touch the
clipboard of the user**.

- Over SSH, text is copied with the `OSC 52` sequence, if the terminal allows it. Terminals do not let programs read their clipboard, so
  Paste inserts what was copied in Oberon last. The terminal's own paste key inserts the real clipboard.
- On Linux, copied text belongs to the program it comes from. It can be gone after Oberon quits, unless the desktop keeps it.
- If the clipboard fails, a modal says so.

## Selection

`src/shared/list-selection.ts` holds the rules for the file tree and the list of changed files, which
follow VS Code. They are plain functions on a `ListSelection`: the selected rows, the cursor and the
anchor. The selection sets a row's background, the cursor its text color. Each list keeps its own
state in a store.

| Action | Selection | Cursor and anchor |
|---|---|---|
| Click | Only this row | This row |
| Cmd/Ctrl+click, Space | Adds or removes the row | This row |
| Shift+click, Shift+arrow, Shift+Home/End | Anchor to this row | The cursor moves, the anchor stays |
| Arrow, Home, End | Unchanged | The cursor moves, the anchor stays |
| Cmd/Ctrl+A | All visible rows | Unchanged |
| Escape | None | The cursor stays, the anchor is cleared |
| Click on empty space | None | None |

- A range replaces the block of selected rows around the anchor, so it can shrink again. Selected
  rows apart from that block stay. Without an anchor, a range starts at the cursor.
- `useVisibleSelection` deselects rows that disappear, also when their folder or group is closed.
- `selectionAfterKey` in `src/shared/selection-keys.ts` handles the keys.

## Resize

OpenTUI lays out and redraws everything itself, and no component is remounted, so
scroll positions and text survive. Only the icons need help: 100 ms after the last
resize, `useRepaintAfterResize` bumps the repaint counter. See
[Icons and images](icons-and-images.md#redrawing-after-a-resize).

`usePixelSize` bumps the counter too, when the terminal reports another size of a cell in pixels. See [Pictures](pictures.md#size-and-scrolling).

## Shutdown

Cmd+W on macOS, Ctrl+W elsewhere, File → Exit, `SIGINT` and `SIGTERM` all call `requestExit`, which asks first if there are
[unsaved files](code-editor.md#leaving-unsaved-files). Cmd+Q does too, if the terminal passes it on, as the bundled one does. Then
`shutdown` in `src/index.tsx` runs. It unmounts React, destroys the renderer and waits for
`renderer.closed`, so the terminal is restored. Ctrl+C is not a quit key
(`exitOnCtrlC: false`).

- In the apps, the close button of the window asks too, and on macOS also **Quit** in the Dock, a logout and a shutdown. See [Closing the window](standalone-apps.md#closing-the-window).
- `SIGHUP` calls `shutdown` at once. It means that the window or tab of the terminal was closed, so nobody can answer a question and
  **unsaved changes are lost**.
- By default, OpenTUI ends the renderer at all these signals itself. `exitSignals` leaves out `SIGINT` and `SIGTERM`, so that the question
  can still be drawn.

## Scrollbars

Every scrolling panel puts its content into `ScrollArea` (`src/shared/ScrollArea.tsx`), so all
scrollbars look and work the same. It places OpenTUI's `ScrollBarRenderable` on the right and below.
Each bar fills its whole side of the content. If both are visible, the corner between them stays empty.

Panels leave no gap above their bottom frame. The last row belongs to the content and the vertical bar, or to the
horizontal bar while that is visible. The vertical bar is beside both, so `ScrollArea` shortens it by one row then, before
the layout of the same frame. It does so only when the horizontal bar comes or goes: every change asks for another frame.

| File in `src/shared/` | Role |
|---|---|
| `ScrollArea.tsx` | The layout |
| `use-bar-options.ts` | Colors, hover and focus |
| `BarArrows.tsx` | The drawn arrows |
| `scroll-bar-element.ts` | Size, hit test and the slim horizontal track |
| `scroll-bar.ts` | Colors of the parts, and the size of the thumb |
| `use-scroll-box-bars.ts` | Connects the bars to a `<scrollbox>` |

The arrows are [drawn icons](icons-and-images.md#icons-on-buttons), which grow under the pointer. `BarArrows` puts them into OpenTUI's arrows with a portal, so clicks, holding an arrow down and
hiding the bar work as before. The left and right arrow are in line with the middle of the slim thumb. The characters of OpenTUI are behind them, and are visible in a terminal without pictures. The arrows cannot be reached with the keyboard.

The bars of OpenTUI keep the first `onChange` they get, so `ScrollArea` always calls the newest function of the panel.

The panel tells the bars their size and position with `syncBar`, and scrolls its content when they
report a change. Until the first `syncBar`, the bars are hidden.

## Colors

`palette` in `src/shared/theme.ts` holds every interface color.

| State | Border | Surface | Text |
|---|---|---|---|
| Focused panel | `highlight` | `surfaceFocus` | `text` |
| Unfocused panel | `borderDim` | `panel` | `textDim` |
| Hovered item | | `surfaceHover` | `text` |
| Hovered icon and its label | | `surfaceHover` | `highlight`, from `iconColor` |
| Selected file | | `surfaceSelected` | |

**Contrast.** The theme follows WCAG 2 level AA: text has a contrast of at least 4.5 to its background, and borders, scrollbar thumbs and other marks one
of 3. `test/theme.test.tsx` checks the pairs, and the colors of whole frames. A new color, or a color on another surface, has to be added there.

- `muted` is the quietest text and still readable on `surfaceHover`. Comments have it too, and are in italics.
- `diffAdded` and `diffRemoved` are behind whole lines of code, so all colors of the code have to be readable on them.
- On `marked`, only `markedText` is readable.
- `track` is darker than `muted`, because the thumb of a scrollbar has to stand out from it. The track itself carries no meaning.
- Not covered: the app behind an open menu, which is inactive, and decoration such as the welcome scene. The background of selected and highlighted rows is
  only a little brighter than the surface. A contrast of 3 there would make the colors of git in these rows unreadable.

OpenTUI's text element has separate colors for when it has focus. It copies them from the
normal colors only once, when it is created, so `CodeEditorPanel` sets both pairs. Otherwise a
file opened from the tree would keep the unfocused colors when the editor gets focus.

`tabColors` in `src/shared/tab-colors.ts` holds the colors of the tabs in both panels. An active
tab or an open menu keeps its own color while hovered. Scrollbar thumbs and
arrows are `accent` with focus, `textDim` without, and `highlight` under the pointer.
