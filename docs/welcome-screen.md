# Welcome screen

The first screen shows the [scene](icons-and-images.md#welcome-scene) in the whole window, and a panel that asks which folder
to open: the current one, one from the system's dialog, or one of the last five.

| File | Role |
|---|---|
| `src/app/WelcomeArea.tsx` | Connects the screen to the recent folders, the dialog and the keyboard |
| `src/app/open-folder.ts` | Shows the dialog and opens a folder, also for **Open Folder** in the menu |
| `src/welcome/WelcomeView.tsx`, `FolderRow.tsx` | The scene with the panel, and one entry |
| `src/welcome/welcome-layout.ts` | What of the panel fits into the window |
| `src/welcome/folder-entries.ts` | The entries |
| `src/welcome/recent-folders.ts` | Reads and saves the recent folders |
| `src/shared/data-folder.ts` | Where Oberon's own folder is |
| `src/menus/folder-picker.ts` | The system's dialog |

## Choosing a folder

- Nothing is selected at first, and **Continue** is disabled until a folder is.
- A click on a folder selects it. **Choose folder** shows the dialog and selects the folder from it. If the dialog is
  cancelled, the selection stays.
- Up and Down move the selection, Enter and Space continue. On **Choose folder**, they show the dialog as long as no folder was
  chosen in it.
- In a low window, the recent folders disappear first, then the space in the panel, then its frame. The two entries and the
  button stay down to 5 rows. The list never scrolls.

## Nothing is read before a folder is chosen

A double-click on the app starts it in the home folder. On macOS, a program that goes through everything in there makes the
system ask for access to Desktop, Documents, Photos and more. For this reason:

- The tree store starts empty. `openFolder` is the only way to fill it.
- Search, git and opencode belong to `CodeTreeView`, which is only mounted once a folder is open. Do not start anything
  that reads the current folder earlier.
- The home folder can still be chosen. Nothing is blocked there, so search and agent mode can bring the system's questions
  back. A note below **Current folder** says so on macOS.
- Recent folders are not checked before they are opened, because that could ask for access too, and a network drive that is
  away can take long to answer.

## Opening a folder

`openFolder` first tries to read the folder. If that fails, a modal says why, and nothing else changes. The folder stays
in the list, because its drive may only be disconnected.

## Oberon's own folder

`dataFolder()` is `.oberon` in the user's home folder: `~/.oberon` on macOS and Linux, `C:\Users\<name>\.oberon` on
Windows. It is created when the first folder is opened. Put other things that Oberon keeps per user there too.

`recent-folders.json` holds the last 10 folders, the newest first:

```json
{ "folders": ["/Users/me/projects/oberon"] }
```

- It is written to a temporary file that then replaces it, so another window never reads half of it.
- A broken or missing file counts as an empty list. If it cannot be saved, the folder opens anyway.
- Windows does not tell upper and lower case apart, so `C:\Code` and `c:\code` are one folder there.
- `test/utils/terminal.ts` replaces the home folder for all tests, so they never touch the user's own list.

## The system's dialog

| System | Started with |
|---|---|
| macOS | `osascript` |
| Linux | `zenity`, which has to be installed |
| Windows | `powershell.exe`, which is part of Windows, with the `FolderBrowserDialog` of .NET |

If the program is missing, a modal says so. The dialog for Windows has not been tried on a real system yet.
