# Changes of a file

A tab of the code editor that shows what git knows about the changes of a file. It opens from the [list of changed files](version-control.md#the-list), and
can only be read and copied.

| File in `src/changes/` | Role |
|---|---|
| `change-tab.ts` | What a tab knows about its changes, what stands for its path, and the words behind its name |
| `use-file-diff.ts` | When to read the changes |
| `read-diff.ts`, `file-diff.ts` | Running `git diff`, and reading its output |
| `ChangeView.tsx` | The view |
| `ChangeBar.tsx`, `change-keys.ts` | The row above the text, and the keys that go from one change to the next |
| `use-changed-text.ts` | Puts the lines into the text element, and keeps the place in them |
| `ChangedText.ts` | The text element: refuses edits, and draws the background of changed lines |
| `ChangeNumbers.tsx`, `line-colors.ts` | The line numbers and signs, and the backgrounds |
| `paint-diff.ts` | The colors of the code |

`TabChanges.tsx` in `src/editor/` puts the view into the panel.

## The tab

- Everything in the editor store goes by the path of a tab. A tab with changes has `changes` and a made-up path, such as `unstaged:/folder/a.ts`. So the same file
  can have a regular tab, one for its staged changes and one for the others.
- **Use `fileTabs` for everything that needs the text of open files**, such as search and the language server, and `fileOfTab` for the real path.
- It peeks and stays like every other tab, see [Peek tabs](code-editor.md#peek-tabs). All kinds share the one peek tab.
- It has no `disk`, so it is never unsaved.
- The name is followed by "(staged)" or "(changes)", in the words of the list, and the letter is that of its own group.
- The text element for editing stays mounted but hidden and has no file meanwhile (`textPath` in `CodeEditorPanel`). Otherwise it would store its own scroll
  position for the tab.

## Reading the changes

git compares, because it knows the staging area, filters and renamed files. `--unified` is so large that the output has the whole file.

| Change | Compared |
|---|---|
| Staged | The last commit and the staging area |
| Not staged | The staging area and the disk |
| Conflict | The last commit and the disk. git's own view of both sides at once has another format |
| New file | Nothing and the disk, with `--no-index` |

- `useFileDiff` runs while the tab is active, on the same beat as the [git status](version-control.md#git-status) (`followFolder`).
- The kind of the change comes from the current status and not from the tab, because staging or renaming a file changes how it has to be read.
- The last changes stay in the store, so that a tab shows them at once when it becomes active again.
- Options turn off the settings of the user that would change the format, such as external tools.
- Without any lines, `note` says why: no changes any more, pictures and other files without text, only another path or other permissions, or git failed.
- git only knows what is saved. Unsaved text of a regular tab is missing here.

## The text

All lines are in one text element, the removed ones above the added ones. So a selection can contain both.

- `ChangedText` is the [text element of the editor](code-editor.md#scrolling-without-the-caret), and scrolls and selects like it. It overrides every method that
  changes the text. New ones of OpenTUI have to be added there.
- Its background is transparent, and it fills the changed rows before the text is drawn. A style with a background would end with the text of a line.
- `ChangeNumbers` draws by hand in the same frame as the text. As elements, the colors would follow a moment later while scrolling.
- The old and the new text are colored apart. Together they are no valid code: a removed `/*` would turn everything below it into a comment.
- A tab starts at the first change, with three lines above it. If the file changes while it is shown, `movedRow` finds the same place again by the old line
  numbers, which stay the same. A selection is lost then.
- The buttons and keys start from the caret, or from the visible lines if the caret is not among them. After the last change comes the first one.
- The backgrounds are as bright as the contrast of comments allows, see [Colors](architecture.md#colors). The signs say the same without color.
