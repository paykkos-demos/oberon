# Version control

The third tab of the [navigation panel](navigation-panel.md): the files with git changes. They can be
selected, and open in a tab with their [changes](changes.md). There are no other actions yet.

| File in `src/version-control/` | Role |
|---|---|
| `use-git-status.ts` | Reads the status again and again |
| `follow-folder.ts` | Runs something again after changes on disk, and regularly |
| `run-git.ts` | Runs git and collects its output |
| `git-status.ts`, `parse-status.ts` | Runs `git status`, and reads its output |
| `read-contributors.ts` | Who committed to a file or folder, for the [info modal](file-tree.md#info) |
| `use-git-errors.ts` | Shows a modal when git fails |
| `watch-folder.ts` | Reports changes on disk |
| `change-groups-store.ts` | Which groups are collapsed |
| `change-selection.ts` | The selected files, and what a click or key does to them |
| `change-rows.ts` | Builds the flat list of rows |
| `change-looks.ts` | The letter and color of each kind of change |
| `change-of-file.ts` | Finds the change of a file, or the most important one in a folder, for the [tabs of the code editor](code-editor.md#marks-on-a-tab) and the [file tree](file-tree.md#git-changes) |
| `ChangesView.tsx`, `GroupRow.tsx`, `FileRow.tsx` | The view and its two kinds of rows |

## Git status

`useGitStatus` gives `CodeTreeView` the branch and the changed files. The branch goes to the
[status bar](architecture.md#status-bar), the number of files to the
[tab](navigation-panel.md#counts), and the files to `ChangesView`, the file tree and the tabs of the code editor.

- `readGitStatus` gets everything from one `git status`. With `-z`, git gives paths as they are, also
  with spaces and accents. Without a branch, the short id of the commit takes its place. If the open
  folder is part of a larger repository, the whole repository counts.
- `followFolder` runs it again 100 ms after a change on disk, and in any case 1 second after the last run.
  `watchFolder` reports the changes, also in folders that are closed in the tree and in `.git`.
  Linux has no watcher for a whole folder tree, so there only the regular run is left.
- `isRead` is false until git has answered for the open folder.
- If git fails for another reason than a missing repository, `error` holds its message. git runs in English, because only that text
  tells the two apart. `useGitErrors` shows the message in a [modal](architecture.md#modals) when git has kept failing for
  1.5 seconds, and shows the same one again only after git worked in between.
- git runs beside the app and takes no locks, so it blocks neither the screen nor other git
  commands.

## The list

There are up to two groups, "Staged" and "Changes", each with a flat list of files sorted by path. A
group without files has no row. A file that was changed again after staging is in both, but counts
once on the tab. New files and conflicts are in "Changes".

- There is no sideways scrolling. A row that is too narrow shortens the folder first, and then the
  name, both in the middle.
- A press on a group row toggles it.
- File rows are selected as in the file tree, see [Selection](architecture.md#selection). Group rows
  cannot be selected, and a range can span both groups. A row is known by its group and path, so a
  file that is staged is no longer selected. Like in the file tree, file rows have no hover color: it
  would look the same as the selection.
- A click opens the [changes](changes.md) of a file in a peek tab, a double-click or Enter in one that stays. With Shift, Cmd or Ctrl, a click only selects.
  Neither takes the focus from the list.
- Only the rows near the visible part are mounted (`src/shared/use-visible-rows.ts`), with empty boxes in place of the others. A
  repository can have thousands of new files, and a row for each would freeze the app. This only
  works because every row is one cell high.
