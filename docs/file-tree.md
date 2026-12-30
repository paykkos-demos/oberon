# File tree

The content of the first tab of the [navigation panel](navigation-panel.md), which draws the frame
and the title around it.

| File in `src/file-tree/` | Role |
|---|---|
| `FileTree.tsx`, `TreeRow.tsx` | The tree and one row |
| `use-tree-bars.ts` | Keeps the scrollbars in step with the rows |
| `tree-store.ts` | The root, open folders and visible entries |
| `read-directory.ts` | Reads and sorts one folder |
| `visible-entries.ts` | Builds the flat list of rows |
| `directory-watchers.ts` | Watches the open folders |
| `git-ignored.ts` | Asks git which files it ignores |
| `excluded-paths.ts`, `glob.ts` | Hidden paths and their patterns |
| `selection-store.ts` | Selection, cursor and range anchor |
| `use-row-clicks.ts` | Single clicks, double-clicks and drags on the rows |
| `use-reveal-row.ts`, `row-layout.ts` | Scrolling to a row, and the widths inside a row |
| `tree-keys.ts`, `row-mouse.ts` | What a key, click or right-click does |

## Reading folders

The first row is the root folder itself, and everything else is below it. It starts open and can
be closed like any folder: `openPaths` contains it. The root is the folder Oberon was started in,
until `openFolder` replaces it and clears everything read so far.

- A folder is read when it is opened, not before. Folders sort first, then names
  without regard to case. An unreadable folder appears empty.
- The root and each open folder have an `fs.watch` watcher. A change reads that folder
  again. Closing a folder closes its watcher.
- Every change builds a new snapshot: a flat, ordered list of visible entries, each
  with its depth.

**Hidden paths** match a pattern in `excludeRules`. Patterns are relative to
the root and support `**`, `*`, `?`, `[abc]`, `[!abc]` and `{a,b}`. Set a pattern to
`false` to turn it off.

**Ignored files** are found with one `git check-ignore` call per snapshot, and are only
dimmed. Outside a git repository nothing is dimmed. The call is synchronous, so its
time adds to every tree update.

## Selection and cursor

They are independent: the selection sets a row's background, the cursor its text color.

| Action | Selection | Cursor | Anchor |
|---|---|---|---|
| `select` | Only this row | This row | This row |
| `reveal` | Only this row, and scrolls to it | This row | This row |
| `toggle` | Adds or removes the row | This row | This row |
| `extend` | Anchor to this row | This row | Unchanged |
| `selectAll` | All visible rows | Unchanged | Unchanged |
| `clear` | None | Unchanged | None |
| `moveCursor`, `setCursor` | Unchanged | Moves | Unchanged |

`extend` acts like `select` when the anchor is missing or no longer visible.

A right-click on a selected row targets the whole selection. On any other row it
selects that row first.

## Following the active tab

When the active tab changes, `useTreeFollowsTab` (`src/app/use-tree-follows-tab.ts`) shows its
file in the tree. The focus does not change.

1. `showFile` opens every closed folder above the file, also the root, and closes the folders that were only
   open for the last [peek tab](code-editor.md#peek-tabs), as one tree update.
2. `reveal` selects the file. It also stores a new `revealed` object, so the panel scrolls even
   if the cursor was already on that row.
3. `useRevealRow` waits for the layout, because new rows have no place before it. It then
   scrolls as little as possible, keeping three rows visible above and below the file where the
   list has them. Sideways, it shows the whole row, or its start if the row is too wide.

If the tree cannot show the file (outside the root, hidden or deleted), no folder is opened
and the selection is cleared. Only a change of tab does this: a folder closed afterwards stays
closed.

`peekFolders` in the tree store lists the folders that were opened for the peek tab. A folder
leaves the list without closing when the peek tab becomes a regular one, or when the user
opens or closes the folder. If the next tab needs a listed folder, it stays open. It then stays
on the list only if that tab is a peek tab too.

## Rows

A row is an indicator (▸, ▾ or blank), an icon and a name, indented two columns per
level.

OpenTUI reports no click count, so `useRowClicks` treats two clicks within 400 ms as a
double-click. The first click opens a peek tab, which can close folders and move the rows. The
second click therefore only has to be on the same screen line, and counts for the row that was
clicked first. A file only opens if the button was also pressed on that line, so a text selection
released over the tree opens nothing.

Names are never shortened. Text left to itself is measured no wider than the visible
area, so each name sets a `minWidth` from `Bun.stringWidth`. Without it, the end of a
long name could not be reached.

When the cursor moves, its row is scrolled into view. The sideways position is put back
afterwards, so the names do not shift.

## Scrollbars

The rows are in a native `<scrollbox>`, but its own bars are off: they cannot leave a gap at their
ends. `ScrollArea` draws the bars instead, the same ones as in the code editor, see
[Scrollbars](architecture.md#scrollbars). `useTreeBars` keeps them and the rows at the same position.
