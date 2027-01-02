# Code editor

| File in `src/editor/` | Role |
|---|---|
| `CodeEditorPanel.tsx` | Connects the hooks below and lays out the panel |
| `IndependentScrollEditor.ts` | The text element: wheel, selection and caret visibility. The [input of the agent](agent-mode.md#output-and-input) uses it too, with wrapped lines |
| `FoldingEditor.ts` | Its base: hides the lines of [folded blocks](#folding) |
| `HeldViewportEditor.ts` | The base of that: a `TextareaRenderable` that can keep the view away from the caret |
| `use-folding.ts`, `fold-marks.ts`, `fold-keys.ts` | Folding with the marks and the keys, and which marks there are |
| `folded-view.ts`, `hidden-lines.ts`, `fold-drawing.ts` | A view that counts without the hidden lines, the conversion of lines and rows, and the drawing |
| `move-folds.ts` | Where folded blocks are after an edit |
| `sideways-drag.ts` | Sideways scrolling while a selection is dragged |
| `wheel.ts` | Wheel direction, and one scroll per event |
| `use-tab-content.ts` | Loads the active tab, saves and restores positions |
| `use-highlighting.ts`, `highlight-painter.ts` | When to paint highlights, and the painting |
| `use-links.ts`, `editor-links.ts` | Highlighting and opening links, and finding the one under the pointer |
| `use-definition-links.ts` | Underlining names with a definition, and opening it |
| `use-suggestions.ts`, `suggestion-session.ts`, `suggestion-keys.ts` | [Suggestions](#suggestions): when the list opens and closes, and its keys |
| `use-name-info.ts`, `InfoBox.tsx` | [Info about names](#info-about-names): when it opens and closes, and the box |
| `use-indentation.ts`, `indent-text.ts`, `indentation.ts`, `indent-keys.ts` | [Indentation](#indentation): the keys, moving lines in the text element, and the style of a file |
| `insert-line.ts`, `new-line.ts`, `opening-parts.ts` | [New lines](#new-lines): changing the text element, what Enter inserts, and where blocks open |
| `use-insert-suggestion.ts`, `apply-suggestion.ts` | Putting an accepted suggestion and its imports into the text |
| `rank-suggestions.ts`, `SuggestionList.tsx`, `suggestion-layout.ts` | Which suggestions fit, the list, and its place and widths |
| `use-matching-pairs.ts`, `matching-pairs.ts` | Highlighting a tag name or bracket together with its partner, and finding both |
| `use-link-keys.ts` | Ctrl, Alt and other keys for both kinds of links |
| `text-positions.ts` | Screen cells to text positions and back |
| `use-reveal.ts` | Jumps to a position in the text |
| `use-modifier-reports.ts` | Makes the terminal report Ctrl on its own |
| `use-viewport-sync.ts` | Reads the viewport and keeps the scrollbars in step |
| `editor-panel-props.ts` | The panel's props |
| `LineNumbers.tsx`, `FoldButton.tsx` | The gutter, and the marks for folding in it |
| `TabBar.tsx`, `Tab.tsx`, `TabCloseButton.tsx`, `tab-rows.ts` | The tabs and how they wrap |
| `TabPicture.tsx` | The [picture](pictures.md) of a tab, instead of its text |
| `TabChanges.tsx` | The [changes](changes.md) of a file, instead of its text |
| `editor-store.ts`, `editor-tab.ts` | Open tabs, and reading a file into one |
| `move-tabs.ts` | New paths for the tabs of renamed files |
| `save-tabs.ts`, `save-to-disk.ts`, `file-text.ts` | [Saving](#saving): which tabs, writing a file, and turning its bytes into text and back |
| `unsaved-store.ts`, `conflict-store.ts`, `FileListModal.tsx` | The questions about unsaved files, and about files that changed on disk |

The scrollbars are shared with the file tree, see [Scrollbars](architecture.md#scrollbars).

The panel leaves one empty column between its frame and its content on the left and right, and none above and below, like the
navigation panel (`CONTENT_MARGIN` in `src/shared/layout.ts`).

Without an open file the panel shows
"no file open" and mounts no text element.

## Tabs

One text element serves all tabs. When the active file changes, `useTabContent`:

1. saves the old file's scroll position and caret to the editor store,
2. replaces the text,
3. restores the new file's caret, then its scroll position,
4. paints its colors (`paintLoaded`), from the cache if the text has not changed since.

Every edit goes to the store through `onContent`. `close` and `closeAll` drop a file's
text, saved positions and [undo history](#undo-and-redo).

### Peek tabs

A single click in the file tree or the [list of changed files](version-control.md#the-list) and going to a definition open a peek tab (`peek` in the
editor store). Its title is italic. `peekPath` names it, and it is always the active tab: `show`
closes it as soon as another tab becomes active. So there is never more than one.

It becomes a regular tab (`keep`, `open` or `setContent`) when

- its title is double-clicked,
- its file is double-clicked in the tree, or opened there with Enter,
- its text is edited, so that looking at another file never closes unsaved changes. Loading a text is no edit.
  `decodeText` already turns `\r\n` into `\n`, as the text element does.

Peeking at a file that has a regular tab only switches to that tab. For the folders a peek tab
opens in the tree, see [Following the active tab](file-tree.md#following-the-active-tab).

### Marks on a tab

Apart from the ×, they are the defaults of VS Code.

- The × is on every tab, and not only on the one under the pointer. It is a [drawn icon](icons-and-images.md#icons-on-buttons) and has a tooltip.
- A tab with unsaved changes shows ● in its place. The pointer turns the dot into ×, but only when it is on the dot itself.
- A file with git changes shows the letter of the [list of changed files](version-control.md#the-list) behind its name, and the name has the same
  color. git only knows the saved text. `changeFinder` in `src/version-control/change-of-file.ts` finds the change of a path. If a file is in both groups, the
  one that is not staged counts.
- A tab with the [changes](changes.md) of a file says so behind the name.
- The letter makes the tab wider, so `tab-rows.ts` has to know about it.

Tab names are cut at 24 characters. Tabs that do not fit wrap onto another row.

### Renamed files

After a [rename](file-tree.md#renaming), `moveTabs` changes the path in the tabs and in everything that is stored by path. Each tab has
an `id` that stays the same. By it, `useTabContent` notices that the text element already shows the right tab, and leaves the text, the caret
and the view alone. The text is colored again if the file now has another language.

## Saving

`disk` in `EditorTab` is the file as Oberon last read or wrote it. A tab is unsaved (`isUnsaved`) while its text differs from that, so undoing everything,
or typing the old text again, clears the mark. `setSaved` also ends the current undo step, so that undo stops at the saved text.

`saveTabs` writes only tabs with unsaved changes. `src/app/save-files.ts` calls it for the [keys](architecture.md#save-keys) and the menu, and shows what went wrong.

- **Nothing else's changes are lost.** `saveToDisk` reads the file again right before it writes. If the bytes are not those that `disk` stands for, it
  writes nothing, and a modal asks whether to overwrite the file. If the file already has the new text, that counts as saved.
- **The bytes stay the same** outside of the edit. `FileText` keeps the byte order mark and the line breaks. If a file mixes line breaks, unchanged lines keep
  theirs, and new lines get the most common one. VS Code would make them all the same.
- `decodeText` checks that the text gives the same bytes again. If not, the file is not UTF-8, and if it could not be read at all, its tab is empty. Saving
  either would destroy it, so `saveProblem` prevents that.
- It writes into the existing file instead of replacing it with a new one, which keeps permissions, owner, symbolic links and hard links. It does not empty the file
  first, and puts the old content back if writing fails, for example on a full disk.
- A file that was deleted is created again, but its folder is not.
- After a failure, the tab keeps its text and its mark.

### Leaving unsaved files

Everything that drops the text of tabs goes through `leaveFiles` in `src/app/leave-files.ts`: quitting, closing a tab and opening another folder. Without unsaved
changes it goes on at once. Otherwise `UnsavedModal` lists the files.

- **Save** goes on only after every file was saved. Otherwise the modal stays open with the files that are left, and says why.
- While the modal asks about quitting, another try to quit changes nothing.
- Use `leaveFiles` for new ways to close tabs. `close` and `closeAll` of the editor store do not ask.

## Undo and redo

OpenTUI's text element has its own undo history, but it belongs to the element and ends when a tab switch
replaces the text. So each tab keeps a history in the editor store (`history` in `EditorTab`), which is dropped with the tab.

- `reportEdit` compares the text before and after each key and paste. It calls `onEdit` at once, with
  the caret before and after. OpenTUI's `onContentChange` comes later and can stand for several edits.
- `setContent` records the edit with `recordEdit`. A step holds only the replaced part of the text, not a copy of all of it.
- `stepHistory` changes the text of the active tab in the store and sets `restored`. `useEditHistory` then changes
  only the differing part in the text element, places the caret, and clears `restored`. The view follows the caret.
- The element's own `undo` and `redo` call `onHistoryStep`, so OpenTUI's keys for them, such as Ctrl+-, use the same history.

Steps are joined like in VS Code. Typing makes one step per word, which ends before a space. Characters
deleted in a row with Backspace, or with Delete, are one step. A line break, a paste, moving the caret, and undo or redo start a new one.
Unlike in VS Code, undo brings back the caret but not the selection.

All text fields work this way:

| Text | Element | Store |
|---|---|---|
| A tab | `IndependentScrollEditor` | `src/editor/editor-store.ts` |
| The [input of the agent](agent-mode.md#output-and-input) | `IndependentScrollEditor` | `src/agent/prompt-store.ts` |
| A [search field](search.md#the-form) | `HistoryInput` | `src/search/search-store.ts` |
| The new name in the [rename modal](file-tree.md#renaming) | `HistoryInput` | `src/file-tree/rename-store.ts` |
| The name in the [modal for a new file or folder](file-tree.md#new-files-and-folders) | `HistoryInput` | `src/file-tree/new-item-store.ts` |

They share `undo-history.ts`, `use-edit-history.ts` and `report-edit.ts` in `src/shared/`. A new text field needs an element that
implements `HistoryElement`, a store with `stepHistory`, a place in `targetStore` in `src/app/undo.ts`, and an `id` that
`focusedText` in `src/app/text-commands.ts` knows. For a single line, use `TextField` from `src/shared/`, which also has a label. In a
[modal](architecture.md#modals), use `ModalTextField`.
 For the keys and the menu, see [Undo and redo keys](architecture.md#undo-and-redo-keys).

## Cut, copy and paste

`src/shared/text-clipboard.ts` does the work for all text fields. See [Clipboard keys](architecture.md#clipboard-keys) for the keys and menus.

- Changes go through `edit` of the text element, which reports them like a key. So each is one step of undo.
- Without a selection, Copy and Cut take the whole line, as in VS Code. Pasting it again adds it above the line of the caret (`pasteLine`). Search
  fields do not do this (`copiesLines`).
- A right-click moves the caret, unless it is on the selection (`placeCaret`).
- Select All moves neither the caret nor the view.

## Indentation

Tab and Shift+Tab work as in VS Code. OpenTUI's text element ignores them, and its Enter starts at the left edge. So the panel sets `onIndentKey`. The input of the agent does not.

| | Tab | Shift+Tab |
|---|---|---|
| Without a selection | Inserts spaces up to the next stop, or a tab | Moves the line back |
| With a selection in one line | Replaces it, but moves the line if all of it is selected | Moves the line back |
| With several lines | Moves them, except empty ones | Moves them back |

- **The list of suggestions comes first.** While it is open, Tab accepts an entry and Shift+Tab does nothing. Indenting ends the session
  (`onIndented`), because a single space from Tab would otherwise ask for suggestions, and the next Tab would accept one.
- **Style:** `indentStyleOf` takes tabs or spaces, and how many, from the lines of the file. It reads the saved text, not the current one: one
  line that was just indented could make a short file look different, and the next Tab would go further. Without indented lines, it is four
  spaces as in VS Code, two in YAML, and a tab in Go and makefiles. `.editorconfig` is not read.
- A line moves to the next or the last stop, even if it was between two. The stars of a block comment stay one column further in.
- Each press is one step of undo.
- `shiftLines` changes only the indentation of each line, so that the lines keep their colors. A selection that ends before the first character
  of a line does not contain that line. But with Shift and the arrow keys, OpenTUI also selects the character under the caret, so that line counts.
- The selection stays, with `keepSelection`. After `setSelection`, Shift and the arrow keys would start a new one. They still begin at the old column
  of the first end, because OpenTUI remembers it as a place on the screen.
- Folded blocks stay folded, although their hidden lines move too. Undo opens them, like other [edits of hidden lines](#folding).

### New lines

Enter keeps the indentation of the line, and goes one step further in behind an opening part (`openingAtEnd`):

- a bracket, except in plain text, Markdown and comments,
- an opening tag, where the language has tags. `findTags` tells them apart from types such as `B<C>`,
- a `:` in Python and YAML, and a block such as `{#if}` in Svelte.

If the closing part is right behind the caret, it goes on a line of its own. An empty line does not keep its indentation, only the next one
gets it.

A closing bracket, or the `/` of `</`, that is typed as the first character of a line first moves the line to the indentation of the line where
the block starts (`alignClosing`). That is a step of undo of its own. `openBracket` only counts brackets, so one in a string can lead to the wrong
line. The tokens that know better come 150 ms after an edit, which is too late here.

Unlike in VS Code, Enter does not continue block comments with a star. Pasted text is not indented.

## Scrolling without the caret

OpenTUI's text element keeps the caret in view: its wheel handler moves the caret, and
its native view scrolls back to the caret on every render. `IndependentScrollEditor`
and its base `HeldViewportEditor` change both.

- Every `setViewport` call passes `moveCursor = false`.
- The native view stops following the caret while a selection exists. After a scroll,
  the element sets an empty selection to use that rule. This is the **hold**
  (`_applyHold`). A real selection is kept, because it has the same effect.

Two more things start the hold, because OpenTUI would scroll to the caret:

- **A resize**, if the view was scrolled away or text is selected. OpenTUI scrolls twice: before the element hears of the new size, and again
  in `onResize`. `onUpdate` remembers the viewport of each frame (`_lastDrawn`), and
  `_putOffsetsBack` restores its offsets both times.
- **Clearing a selection from outside the text**, such as with a click on a line number.

A handled key, a paste, a click in the text or a tab switch ends the hold, and the
view follows the caret again. The caret is hidden while it is outside the view.

| Method | Use |
|---|---|
| `scrollAxisTo(axis, offset)` | Scroll one axis, clamped to the text. The scrollbars use it |
| `restoreScroll(x, y)` | Restore a saved position. Kept for later resizes, because the element may not have its final size yet |
| `releaseViewport()` | End the hold |

Do not call `setViewport` from the panel: the next render would undo it.

### Dragging a selection past the edge

OpenTUI scrolls up and down while a selection is dragged near the top or bottom, but
not sideways. `SidewaysDrag` adds that:

- It scrolls 32 columns a second, for as long as the pointer is held on the first or
  last column of the text or beyond it. That is twice OpenTUI's 16 rows a second,
  because a cell is about half as wide as it is tall.
- It runs up to the end of the longest line, like the scrollbar. The line that holds the
  caret or the pointer does not limit it, so it also scrolls from a short or empty line.
- After each step it extends the selection to the text now under the pointer. It calls the
  view's `updateLocalSelection` itself: OpenTUI's `requestSelectionUpdate` would stop the
  up and down scrolling whenever the selection stays the same, as it does past the end of
  a short line.

Both axes can scroll at once. Releasing the button ends it.

## Scrollbars

Both bars are OpenTUI's `ScrollBarRenderable`, registered as `<scroll-bar>`.

The text element has no scroll event, so `useViewportSync` reads the viewport 30
times a second and copies it into the bars (`syncBar`). A bar's `onChange` calls
`scrollAxisTo`. `syncingRef` marks the panel's own updates so they do not count as
user scrolling.

Three things are adjusted by hand:

- **Thumb size.** `syncBar` corrects the slider's viewport size, so the thumb matches
  the visible share of the text.
- **Thickness.** `paintSlimTrack` redraws the horizontal track with `▄`, because a full cell
  looks twice as thick as the vertical bar.
- **Hover.** `partAt` finds the arrow or thumb under the pointer, and an effect colors
  that part. A dragged thumb stays highlighted until release.

A bar stops presses from reaching the panel, so its `onMouse` handler also reports
focus.

## Gutter

The line numbers are plain text in a column beside the editor. They are drawn from the
same viewport reading as the scrollbars, for the visible lines only, so they stay in
place when the text scrolls sideways. The column grows with the number of digits. Lines
do not wrap, so one row is always one line. The column left of the numbers holds the marks for [folding](#folding), with an empty one between them.

## Folding

OpenTUI cannot hide lines. The text element keeps the whole text and draws only the lines that are left. So undo, saving, search,
highlighting and the language server need to know nothing about folded blocks.

**Rows and lines.** A *line* counts in the text, a *row* counts what is left of it. `foldView` changes the methods of the element's `editorView`
so that they count in rows. The scrollbars, the wheel, dragging and OpenTUI's own code go through them and work as before. Only code that
needs a real line converts, with `lineAt(row)` and `rowOf(line)` of the element. A saved scroll position is in rows.

- Nothing of this is active while no block is folded. The input of the agent never folds.
- OpenTUI scrolls to the caret by lines, which would be wrong here. So with folded blocks the element always uses the [hold](#scrolling-without-the-caret),
  and `_showCaret` follows the caret instead.
- `FoldPainter` draws each run of visible lines with a view of its own, because OpenTUI draws a view only after the whole frame is laid out. The
  element's own view is not drawn, but OpenTUI takes the place of the caret from it. `aimAtCaret` scrolls it so that this place is right.

**Blocks.** `findFolds` finds them when the text is painted, see [Blocks](syntax-highlighting.md#blocks). Until the next paint, `moveBlocks` moves the
marks along with an edit.

**Folded blocks** are in `folds` of the editor store, by path. The element changes them and reports that with `onFolds`. They last as long as the tab.

- The caret is never in a hidden line. Folding moves it to the end of the block's first line, arrow keys skip the block, and everything else
  that puts it there, such as undo or going to a definition, opens the block (`showLine`).
- An edit moves the folded blocks below it. If it changes hidden lines, the block opens, so nothing changes unseen (`moveFolds`). Only
  [indenting](#indentation) keeps it folded.
- A selection across a folded block contains its hidden lines, as in VS Code.
- A folded block always keeps its mark, even if the text is no block any more, so that it can be opened.

Unlike in VS Code, the marks of open blocks are always visible, not only under the pointer, and they are left of the numbers. The keys are those of VS Code for
Fold and Unfold.

## Highlighting

A file is painted in the same step that loads its text, so it is never drawn without colors. That takes about 15 ms for a few hundred lines. The highlighter
is loaded with the panel, before the first file is opened. OpenTUI reports the loaded text as a change only later, which `paintedRef` recognizes.

After an edit, a repaint runs 150 ms after the last one and covers the whole text. See
[Syntax highlighting](syntax-highlighting.md).

## Links

"Ctrl" here also means Cmd on macOS, see [Cmd and Ctrl](architecture.md#cmd-and-ctrl).

`findLinks` in `src/highlighting/find-links.ts` finds the addresses in a line. Only
`http`, `https` and `mailto` count, and only in Markdown and MDX files (`hasLinks`). The painter
gives them the `markup.link.url` style on top of the syntax colors.

`useLinks` tracks the link under the pointer and whether Ctrl is held. The link gets the
`markup.link.hover` color, and with Ctrl `markup.link.active`, which adds the underline.
Releasing the button with Ctrl held calls `onOpenLink`. A drag does not color or open a
link. Losing the terminal's focus or pressing a key ends the hover until the pointer moves. `src/app/open-url.ts` passes the address to `open` or `xdg-open`.

- **Ctrl on its own** is only reported in a stricter keyboard mode, which can lose
  characters typed with Option. `useModifierReports` turns it on when the pointer enters
  a link, and off when it leaves, at a click without Ctrl, or at a key press. Pressing
  Option also turns it off, before the character typed with it arrives. Mouse
  events also carry Ctrl, so terminals without that mode still work. There, the underline
  changes only when the pointer moves. WezTerm on macOS is one of them, so the mode stays off
  there. The [bundled terminal](standalone-apps.md#the-bundled-terminal) reports both keys itself.
- **Selection:** OpenTUI extends the current selection on Ctrl+click. While a link is
  active, `selectionLocked` makes the editor ignore that.

## Tag names and brackets

`useMatchingPairs` highlights the tag name under the pointer and the one at the caret, each with the name in its opening or closing tag. A
tag on its own, such as `<br>`, is highlighted alone. `findTags` finds the names, see
[Tags](syntax-highlighting.md#tags-and-template-literals). It runs again when the text has changed.

- The caret counts at both ends of a name, but only while the editor has the focus.
- The highlight (`tag.hover`) is orange like a hovered link, on the hover background. It has a higher priority than the syntax
  colors, and a lower one than an underlined definition.
- A bracket, one of `()`, `[]` and `{}`, is highlighted in the same way in every kind of file, but not without a partner. At the caret it
  is one pair at most: that of the bracket right behind the caret, or else of the one before it.
- `findBrackets` needs the tokens, so the brackets come from the painter, 150 ms after an edit (`painted`). Until then, `bracketFinder`
  moves them along with the text. So the highlight stays while you type between two brackets. See
  [Brackets](syntax-highlighting.md#brackets) for which ones belong together.
- When `useDefinitionLinks` underlines a tag name, it underlines the same part of its partner too (`rangesInTags`).
  Its style `tag.definition` keeps the background of the hover.
- The painter, the links and the matching pairs each mark their highlights with an `hlRef` of their own, so one can be replaced
  without removing the others.

## Go to definition

In TypeScript, JavaScript, Vue, Svelte, Astro and MDX files (`hasDefinitions` in `src/language/component-files.ts`), Ctrl
underlines the name under the pointer if it has a definition, and Ctrl+click opens it. See
[Language server](language-server.md) for where the answer comes from.

- `useDefinitionLinks` asks only while Ctrl is held, once per name: the answer holds the
  range to underline. Answers that come after the pointer, a key or the tab moved on are
  dropped. A click waits for its answer, which matters while the server starts.
- `useModifierReports` is on while the pointer moves over the text, not only over a link,
  because Ctrl alone must be noticed on any name.
- `openAt` in the editor store opens a peek tab, or switches to it, and sets `reveal`.
  `useReveal` runs after `useTabContent` has loaded the text. It places the caret and, if
  the line is not visible, scrolls it to a third of the height. Then it clears `reveal`.
- Columns are not characters: tabs and wide characters take several cells. Convert with
  `text-positions.ts`.

## Info about names

When the pointer rests on a name for 1 second (`INFO_DELAY_MS`), a box shows its definition or type, and its doc comment, as in VS Code. It works in the
same files as [Go to definition](#go-to-definition). See [Language server](language-server.md#info-about-names) for the texts.

**It is no overlay**, so it does not use `useOverlay` and does not dim the app. The tooltips of buttons take 3 seconds and do.

- **Timing:** moving inside of a name does not start the time again. `useNameInfo` asks the server after half of it, so that the answer is there in time.
  The server's range then decides what belongs to the name, such as a whole path in an import.
- **Place:** right above the name, or below it without enough space there (`placeAtWord`, as for the suggestions). It never covers the tabs, because the
  terminal draws their icons above everything.
- **The pointer can move onto the box**, to scroll it. OpenTUI sends the text an `out` event then, whose position tells where the pointer went.
- **Closing:** when the pointer leaves both, and at a click or the wheel on the text, a key, a menu, a resize, or another tab. It stays away while the
  suggestions are open.
- **Colors:** `docChunks` in `src/highlighting/doc-text.ts` colors the doc comment and leaves out the signs of Markdown. `wrapChunks` in `src/shared/` wraps
  the rows by hand, because the height has to be known before the box is placed.

## Suggestions

A list at the caret with what can be written there. `suggest` in `src/app/suggest.ts` decides where the entries come from:

| File | Source |
|---|---|
| TypeScript, JavaScript, Vue, Svelte, Astro, MDX | The [language server](language-server.md#suggestions) |
| Other languages | The words of all open tabs in the same language, as in VS Code |
| Markdown, plain text, and places without code in the files above | The same words, but only with the key |

**It is no overlay.** Typing goes on while it is open, so unlike menus it does not use `useOverlay`, does not dim the app, and takes only the keys
below. All others reach the text. It is a child of the panel and stays inside it. An open menu or modal (`isCovered`) closes it.

| Key | Effect |
|---|---|
| Ctrl+Space, Ctrl+I, on macOS also Cmd+I and Option+Escape | Open it. If there is nothing, it says so |
| Up, Down, Page Up, Page Down | Choose an entry |
| Tab, Enter | Accept it. While the list is closed, Tab [indents](#indentation) |
| Escape | Close it |

These are the defaults of VS Code. macOS keeps Ctrl+Space if it switches between keyboard layouts, and most terminals cannot tell Ctrl+I from Tab.
Enter makes a new line if the word is already complete.

- **Opening:** the first letter of a name opens it, and so does any other letter at its end while it is closed. `TRIGGER_CHARACTERS`, such as a dot, are
  passed to the server, which decides by what is around them.
- **A session** lasts from the question until the list closes. Its answer stays while the same word goes on (`isStillInWord`), so
  typing only filters it. An answer that comes after the session has ended is dropped.
- **Closing:** when nothing fits, the caret leaves the word, the text scrolls with the wheel, or a click goes elsewhere. `onKeyAfter` of the text
  element notices a caret that moved without an edit.
- **Order:** `rankSuggestions` puts beginnings first, then parts of names (`gba` for `getBoundsAt`), then the order of the server. VS Code also
  finds letters inside of words, which brings up many wrong entries.
- **Accepting** is one step of undo, also with an import. For that, the imports of the highlighted entry are asked for before it is accepted. If
  that was too early, the import follows as a second step. `moveEdit` finds its place in the text of now, or drops it.
- The text behind the caret stays, as in VS Code.
- The pointer highlights an entry only when it moves, because the list can open right under it.
