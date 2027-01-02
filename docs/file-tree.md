# File tree

The content of the first tab of the [navigation panel](navigation-panel.md), which draws the frame
and the title around it.

| File in `src/file-tree/` | Role |
|---|---|
| `FileTree.tsx`, `TreeRow.tsx` | The tree and one row |
| `tree-store.ts` | The root, open folders and visible entries |
| `read-directory.ts` | Reads and sorts one folder |
| `visible-entries.ts` | Builds the flat list of rows |
| `directory-watchers.ts` | Watches the open folders |
| `git-ignored.ts` | Asks git which files it ignores |
| `excluded-paths.ts` | Hidden paths. Their patterns are read by `src/shared/glob.ts` |
| `selection-store.ts` | The selection, and the row to scroll to |
| `use-row-clicks.ts` | Single clicks, double-clicks and drags on the rows |
| `use-reveal-row.ts`, `row-layout.ts` | Scrolling to a row, and the widths inside a row |
| `tree-keys.ts`, `row-mouse.ts` | What a key, click or right-click does |
| `RenameModal.tsx`, `rename-store.ts` | The modal that asks for a new name, and its text |
| `NewItemModal.tsx`, `new-item-store.ts` | The modal that asks for the name of a new file or folder, and its text |
| `DeleteModal.tsx`, `delete-store.ts` | The modal that asks before deleting, and what would be deleted. Its list is `PathList` in `src/shared/` |
| `list-contents.ts` | Lists items and everything in them |
| `trash.ts` | The trash of each system |
| `InfoModal.tsx`, `InfoHeader.tsx`, `info-store.ts` | The modal with the details of an item, its icon and name, and what is known so far |
| `ContributorsSection.tsx` | The people who committed to the item, in the same modal |
| `file-info.ts`, `file-type.ts` | Reads the details, and names the type |
| `folder-size.ts`, `use-picture-size.ts` | What takes longer: adding up a folder, and the dimensions of a picture |
| `info-details.ts`, `DetailRow.tsx` | The texts of the details, and one row of them. The modals for names use the row too |
| `NameModal.tsx`, `name-store.ts` | What the modals and stores for names have in common |
| `item-name.ts` | Which names are allowed |
| `rename-on-disk.ts`, `create-on-disk.ts` | The rename itself, and creating a file or folder |

## Reading folders

The first row is the root folder itself, and everything else is below it. It starts open and can
be closed like any folder: `openPaths` contains it. The tree is empty until
`openFolder` sets the root, see [Welcome screen](welcome-screen.md). It clears everything read so far.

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

The rules are shared with the list of changed files, see [Selection](architecture.md#selection).
`reveal` in the selection store also scrolls to the row.

A right-click on a selected row targets the whole selection. On any other row it
selects that row first.

A click on ▸ or ▾ opens or closes the folder and leaves the selection alone. With Shift or Cmd/Ctrl it
only selects.

## Renaming

Rename in the context menu changes the user's own files, so it must never lose anything. The menu offers it for a single
row, but not for the root, whose path everything else depends on.

`submitRename` in `src/app/` does these steps. If one fails, the modal stays open and says why.

1. `nameProblem` checks the name. The modal does too while the user types, and disables its button. Windows has rules of its own.
2. `tabInTheWay` looks for an open tab that already has the new path, because its file was deleted. Two tabs cannot share a path.
3. `renameOnDisk` refuses a name that another item has. **The system's rename replaces files without asking**, so do not call it
   anywhere else. Between the check and the rename, another program could still create that name. Node's file functions have no rename that refuses to replace.
4. `rename` in the tree store moves the open folders and their watchers to the new path. Nothing inside the folder is watched
   during the rename, because Windows refuses to rename a folder with a watcher in it.
5. `moveTabs` gives the [open tabs](code-editor.md#renamed-files) their new path, and the tree selects the item.

macOS and Windows find a file by its name in any case, so `a.txt` is in the way of `A.txt`. `isTaken` allows that only if both
names are the same item and differ in nothing but the case. Renaming on Windows has not been tried on a real system yet.

## New files and folders

New in the context menu has a [submenu](architecture.md#submenus) with File and Folder. The menu offers it for a single folder, also
for the root. `submitNewItem` in `src/app/` does these steps. If one fails, the modal stays open and says why.

1. `nameProblem` checks the name, as for a rename. The modal shows no problem before the first edit, because the field starts empty.
2. `tabAt` looks for an open tab that already has the path, because its file was deleted.
3. `createOnDisk` creates an empty file or folder. The system refuses a name that exists in the same step, so unlike a rename,
   nothing can come between. It creates no missing folders above the item.
4. `openAndRead` in the tree store opens the folder, which then stays open even if it was only open for a peek tab, and the tree
   selects the new item. A new file is not opened in a tab.

Names that the tree hides, such as `.git`, are created too, but do not appear.

## Deleting

Delete in the context menu moves items to the trash of the system, and **never deletes for good**, also not if there is no trash. The
menu offers it for one or more rows, but not if the root is one of them.

`ask` in the delete store leaves out items inside another selected folder (`outermost`), then lists everything that would go:

- `listContents` reads the disk, not the tree, so hidden files such as `.git` are listed too. It does not follow links.
- Folders can be huge, so it reports its rows while it still reads, and `PathList` mounts only the visible ones. **Delete** is disabled
  until the list is complete.

`submitDelete` in `src/app/` then does these steps:

1. `remove` in the tree store stops watching the folders, because Windows refuses to move a watched folder.
2. `moveToTrash` moves the items. It only reports a reason for failures.
3. The disk is checked for what is left. **Do not trust the system's answer**: macOS reports success for items on its read-only system
   disk, although they stay.
4. `closeTabsIn` closes the tabs of deleted files. A tab with changed text stays open, because that text is nowhere else. The modal names these tabs.
5. If something is left, the modal stays open with a new list of it and the reason.

| System | Trash |
|---|---|
| macOS | `NSFileManager`, through a script for `osascript`. Asking the Finder would need a permission of its own |
| Windows | The recycle bin, through PowerShell. Drives without one are refused. Windows itself asks before it deletes something that is too large for it. Not tried on a real system yet |
| Linux | `gio trash`. Not tried on a real system yet |

`src/index.tsx` sets the trash of the system with `setTrash`. Before that, and in tests, there is none, so **tests never put anything
into the trash of the user**.

## Info

Info in the context menu shows the details of a single item, also of the root. `show` in the info store reads them once, so the modal does
not follow later changes on the disk.

- The modal never waits. `folderSize` reports its sum while it still counts, and closing the modal stops it. The dimensions of a picture
  come later too.
- Like the list for [deleting](#deleting), the sum is about the disk, not the tree: it has hidden files such as `.git`, and does not follow links.
  It adds up the lengths of the files, which is not the space they take on the disk. What cannot be read is counted in a row of its own.
- A link is described itself, with what it points to.
- Only regular files are opened to read their dimensions. A pipe would wait forever.
- Windows has no permissions like `rwxr-xr-x`. Node only reports whether a file is read-only there, so the modal says just that. Not tried on a real system yet.
- `languageName` in `src/highlighting/` names the type of a file with code. Other files are named after their ending.

The icon is the one of the row, as large as the [tab icons](icons-and-images.md#tab-icons). Pictures and texts start at whole rows, so a picture with
an odd height can never be centered beside two rows of text. Therefore `InfoHeader` draws the icon into a picture of four rows, with an empty row
above and below it. That row takes the place of the modal's own empty row at the top (`startsAtTop`).

**Contributors** is folded whenever the modal opens, and git only runs once it is unfolded.

- `readContributors` in `src/version-control/` counts the commits of one `git log`, without merges. For a file it uses `--follow`, so commits from before
  a rename count. git cannot do that for folders. Folding the section or closing the modal ends git.
- People are told apart by their name, because many have several addresses. A `.mailmap` file is used. Co-authors, who are only named in the text of a commit, are not counted.
- In a low window, the list gets shorter before the details do.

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

A rename also changes the path of the active tab, but not its `id`. So the tree does not take it for another tab, and opens no folders.

## Rows

A row is an indicator (▸, ▾ or blank), an icon and a name, indented two columns per
level. The arrows are [drawn](icons-and-images.md#icons-on-buttons), and one grows when the pointer is on it. The row under the pointer has the color of hover, and a selected one always that
of the selection (`surfaceSelected`).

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

### Git changes

Changed files have the color and the letter of the [list of changed files](version-control.md#the-list), as in VS Code. A folder has the color of the most important
change in it, and no sign, which would look like a second arrow. Colors and letters come from [`changeFinder`](version-control.md#git-status), through the `changeOf` prop.

- git only knows the saved text, so unsaved changes show on the [tab](code-editor.md#marks-on-a-tab) alone.
- The cursor's blue hides the color of the name, but not in a selected row: the active tab's file is always selected, and it is the one that is being changed.
- Deleted files do not color their folders, because the tree does not show them.

## Scrollbars

The rows are in a native `<scrollbox>`, but its own bars are off: they cannot leave a gap at their
ends. `ScrollArea` draws the bars instead, the same ones as in the code editor, see
[Scrollbars](architecture.md#scrollbars). `useScrollBoxBars` keeps them and the rows at the same position.
