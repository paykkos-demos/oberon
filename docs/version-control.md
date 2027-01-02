# Version control

The third tab of the [navigation panel](navigation-panel.md): the files with git changes. They can be
selected, and open in a tab with their [changes](changes.md). There are no other actions yet.

This folder also has the [branch picker](#branch-picker), which opens from the status bar.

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
| `branch-picker-store.ts` | The open branch picker: its branches, the selected one, and what it is doing |
| `BranchPicker.tsx`, `BranchList.tsx`, `BranchRow.tsx` | The branch picker, one of its two lists, and a row |
| `read-branches.ts`, `branch-text.ts` | Reads the branches, and turns them into signs, ages and details |
| `DeleteBranchButton.tsx`, `DeleteBranchModal.tsx`, `delete-branch.ts` | Deletes a branch after a question |
| `SwitchReason.tsx` | Why a switch is not possible, and the files that are in the way |
| `fetch-branches.ts` | Runs `git fetch` |
| `switch-problem.ts`, `switch-branch.ts` | What stands in the way of a switch, and the switch itself |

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

## Branch picker

A click on the branch in the [status bar](architecture.md#status-bar) always opens it, also with uncommitted changes, so that the
branches can be looked up at any time. **Switch** is disabled while a switch is not possible, and the reason is above the buttons. `src/app/pick-branch.ts` connects it to the editor, the
file tree and the agent.

It is a [modal](architecture.md#modals) with two lists of a fixed size. Names are never shortened, so the lists also scroll sideways. The branches are read with one
`git for-each-ref` when it opens, after a fetch, and before and after each try to switch.

- git does not store when a branch was pushed, so the lists show the age of the last commit.
- The signs compare a local branch with its upstream, as git knew it at the last fetch. `compareByName` finds the remote branch of one that was pushed without an
  upstream.
- The button at the top right runs `git fetch --all`. It does not prune, so branches that were deleted on the remote stay until the user prunes them, unless
  `fetch.prune` is set. Closing the picker ends the fetch.
- `runGitAlone` runs everything that can ask for a password or start a hook. It has no terminal, because a question of ssh or git would go across the screen.
  git then fails, and the modal says to fetch once in a terminal.

### Deleting

Each row starts with ×, except for the current branch, whose ● is in its place. It is before the name, so that a long name does not push it out of view. `BranchList` draws
its tooltip, because the scrolling part would cut it off. `src/app/remove-branch.ts` runs the rest.

- A modal above the picker asks first. `countOwnCommits` counts the commits that no other branch or tag has, because those are lost. Therefore Oberon uses `git branch -D`,
  and not `-d`, which only compares with the upstream or the current branch.
- If the branch got other commits since the question, it stays. For a remote branch, the remote checks that (`--force-with-lease`).
- A remote branch is deleted with `git push`, which also runs the `pre-push` hook of the user. **Abort** stops waiting, but the remote may have deleted it already.
- Deleting one never touches the other: the remote branch stays when its local one is deleted, and the other way round.

### Switching

`check` in `pick-branch.ts` looks for a problem when the picker opens, when a branch is selected, and then like the [git status](#git-status) after each
change on disk and every second. So the button works as soon as the reason is gone. Without a selected branch, only what counts for all branches is checked. The first
problem is shown in `SwitchReason`. It names up to three files in one row, and a click on that row opens a list of all of them, five rows high:

1. The agent is working, or a tab has unsaved changes.
2. A rebase, merge, cherry-pick, revert or bisect is in progress, or a lock file of git exists.
3. A file that git knows has changes, staged or not. Stashed changes and new files are no problem.
4. No branch is checked out, and no branch has its last commits.
5. The selected branch is the current one, or another worktree has it checked out.
6. A remote branch is selected whose local one exists already, or cannot be created, such as `feat/a` beside a branch `feat`.
7. The branch would replace files that git does not know or ignores (`filesInTheWay`).

The button only works once `checked` in the store is the selected branch. `switchToSelected` then reads the branches and checks once more, because something can have changed
since. What it finds, and what git still refuses, is shown in a modal above the picker, with all files.

A switch that fails leaves nothing half done:

- `--no-overwrite-ignore` keeps git from replacing ignored files such as `.env`, which it does by default. New files it never replaces.
- For a remote branch, the local one is created before the switch and deleted again if that fails. `git switch --create` would notice only after changing the files
  that the name is not possible.
- A hook can make git fail after the switch. Therefore `switchBranch` looks at the current branch and not only at the exit code.

After a switch, `followBranch` updates everything without waiting for the watchers: the file tree reads its open folders again, `reloadTabs` reads the files of all tabs and
closes those of files that are gone, the language server starts anew, and the search runs again. A changed file gets a new tab `id`, which
makes the editor load it. It keeps the caret and the scroll position, but not its folded blocks and its undo history, which belong to the old text. The git status
follows by itself.
