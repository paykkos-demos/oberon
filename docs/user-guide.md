# User guide

## Start and quit

```bash
bun install
bun run start
```

The welcome screen shows a moving space scene in the whole window. Its panel asks which folder to open:

- **Current folder** is the one you started Oberon in. After a double-click on the app, that is your home folder.
- **Choose folder** (Ctrl+O) shows the system's folder dialog.
- **recent folders** lists up to five folders that you opened before, the newest first. A low window shows fewer.

Click a folder and then **Continue**, which works once a folder is selected. With the keyboard, use Up, Down and Enter.

Oberon does not read any folder before that. In your home folder, file search and agent mode go through everything you have,
so macOS may ask for access to Documents, Photos and more.

Oberon keeps the recent folders in `.oberon` in your home folder, on Windows in your profile folder.

Ctrl+W quits, or Cmd+W on macOS. If files have [unsaved changes](#save), Oberon lists them and asks first.

Oberon needs a terminal with mouse reporting, and one with inline images for sharp
icons. The [README](../README.md#recommended-terminal) lists terminals and the iTerm2
setting that right-click needs.

## Panels and focus

The navigation panel is on the left and the code editor on the right. One of them has focus,
shown by an orange border. Click or scroll in a panel to focus it. There is no key for
switching focus.

Drag the borders between the panels to change their widths. They light up when
you point at them. The width is not kept after you quit.

## Navigation panel

The icons on the left switch between four tabs. Rest the pointer on one for 3
seconds to see its name:

- **File tree**
- **File search**
- **Version control**
- **Agent mode**

Click the active tab again to hide its content, which leaves more room for the editor. Click any tab
to bring the panel back at its previous width.

The number on the version control tab is the number of files with git changes. It follows every change on disk.

## File search

This tab searches the text of all files in the open folder while you type. Press Enter to search again, for
example after files changed. The number on its tab is the number of results in all files, up to 99+.

| Button | Name | Result |
|---|---|---|
| Aa | Match case | Tells upper and lower case apart |
| ab | Match word | Finds whole words only |
| .* | Use regular expression | Reads the text as a regular expression |
| ··· | Toggle search details | Shows the fields for files to include and exclude |

Write patterns into those two fields, separated by commas, such as `*.ts, src/app`. A folder stands
for everything in it. Start with `./` for a place directly in the open folder. Tab moves to the next field.

`node_modules` and files that git ignores are not searched. To search one, write its name into **Files to
include**, for example `node_modules/react`.

Click a result to open it in a [peek tab](#peek-tabs) with the text selected. Click a file to hide its results, or to show them again.
The arrows at the right above the results do that for all files at once.

## Agent mode

This tab connects Oberon to [opencode](https://opencode.ai), which has to be installed and configured
separately. It connects when you first open the tab, and again when you open another folder. If that fails, the tab says what is needed, and the
reason is below **Try to connect**.

Once it is connected, choose a **Model**. The list has all models that opencode knows, and starts with the one
opencode is configured to use.

As long as you are in agent mode, an **output** and an **input** panel replace the code editor, also when you hide
the content of the tab. Go to another tab to see your files again. Drag the borders between
them to change their heights. 

Write into the input and press **Send**. Enter makes a new line. Shift+Enter presses the button, which turns orange while
you hold Shift. While the agent works, a blue light
runs above the button, which is **Stop** then. The light is also on the icon of the agent tab, so you see it from the other
tabs. An orange **?** there means that the agent waits for you, a red **!** that something went wrong, and a green **✓** that
it is done. The output then goes to the beginning of the answer, unless you have scrolled up. The output shows

- your messages, on a dark background, and the answers,
- **Thoughts**, which you can click to read,
- the tools that the agent uses, with ✓ or ✗ when they are done,
- what the agent wanted to change, and your decision,
- questions with options to click. Some also take an answer that you type into the input.

**The agent asks before it changes files or runs a command.** A window with **Allow** and **Deny** comes up, and stays until you
decide. With **Allow**, the agent goes on with it. With **Deny**, it goes on without it. The agent can read files without asking.

Tick **Allow everything for this session** before you press Allow, and the agent does not ask again, neither for files nor for commands. The
output still shows what it did. This ends when you reset the session, open another folder or quit Oberon.

**Reset session** deletes the conversation after you confirm it. The agent forgets everything, but changed files stay as they are.
Choosing another model goes on with the same conversation. Opening another folder starts a new one.

## Version control

This tab lists the files with git changes in up to two groups, **Staged** and **Changes**. Click a
group to close or open it. A group without files is not shown. The list follows every change on disk.

Each row shows the file, its folder and a letter:

| Letter | Meaning |
|---|---|
| M | Modified |
| A | Added |
| U | New, and not known to git yet |
| D | Deleted |
| R, C | Renamed, copied |
| ! | Merge conflict |

Click a file to see its changes in a [peek tab](#peek-tabs). Double-click it, or press Enter, to open them in a tab that stays. Cmd, Ctrl and Shift select several files
as in the [file tree](#file-tree).

A file that was changed again after it was staged is in both groups. Names that do not fit are
shortened in the middle.

### Add and revert

Each file has buttons at the end of its row. Those of a group do the same with all its files.

| Button | Result |
|---|---|
| + | Adds the changes to **Staged**, for the next commit. For a file with a merge conflict, this means that it is solved |
| − | Takes them out of **Staged** again. The file itself stays as it is |
| ↶ | Undoes the changes that are not staged. A window asks first, because they are lost for good. New files go to the trash |

Files with text that is not saved cannot be reverted. Save or undo it first.

### Commit

Press **Commit** below the list to commit everything in **Staged**. A window asks for the message. Enter starts a new line, and Shift+Enter commits. Not every terminal can tell Shift+Enter
apart; Tab leads to the button everywhere. Click **Message** to close or open the text. If you abort, it is still there the next time.

Tick **Amend the last commit** to replace that commit, for example to change its message or to add a forgotten file. If it is pushed already, a warning appears: the branch could then only be
pushed with force, which Oberon never does.

### Changes of a file

The tab shows the whole file, with removed lines in red and a **-**, and added ones in green and a **+**. The two columns of numbers are the lines before and
after the change. **(changes)** or **(staged)** behind the name tells it apart from the regular tab of the file, which can be open at the same time.

| Button | Keys | Result |
|---|---|---|
| ↓ | Option+F5 on macOS, Alt+F5 elsewhere | Go to the next change |
| ↑ | Shift+Option+F5 on macOS, Shift+Alt+F5 elsewhere | Go to the previous change |

The keys work while the code editor has the focus.

- You can select and copy the text, but not edit it. Open the file from the file tree for that.
- **(staged)** compares the last commit with what you staged, **(changes)** compares that with the file on your disk. Text that you have not saved is not in it.
- It follows every change on disk. After a commit, the tab stays and says that there are no changes.
- Pictures and other files without text cannot be compared.

## Status bar

The row at the bottom shows the current git branch, or the short id of the commit if no branch is
checked out. It changes when you switch branches in another program. If the open folder has no git repository, the row says so,
after the path of the folder.
If git itself fails, for example because it is not installed, a window shows the reason.

### Switch branches

Click the branch to open a window with all local and remote branches. The current one is gray and has a **●**. Behind each name is the age of its last commit, and these signs:

| Sign | Meaning |
|---|---|
| ↑ | Never pushed. With a number: so many commits are not pushed |
| ↓ | With a number: so many commits are not pulled |
| ! | The remote branch was deleted |

Click a branch for its details. **Switch** goes to it, and **Abort** closes the window. For a remote branch, Oberon creates the local one.
Open tabs, the file tree and the search follow. Tabs of files that the branch does not have close, and the undo history of changed files ends.

The **↻** at the top right fetches the newest state of all remotes. It changes none of your files. Oberon cannot ask for a password, so if git needs one, fetch once in
a terminal.

The **↑** is a button that pushes the branch, also one that is not the current branch. A window asks first. The branch goes to a remote branch of the same name, which is created if there is none. If a branch shows
both ↑ and ↓, pull first.

The **↓** of the current branch is a button that brings your files up to date. It only shows if there is something to pull, so fetch with **↻** first to see what is new. If you and somebody else both have new commits, nothing changes, and a window says so. Merge
them in a terminal. Other branches show the ↓ only as a sign.

The **×** before a name deletes the branch. A window asks first, and says how many commits would be lost because no other branch has them. Deleting a local branch keeps
the remote one, and the other way round. A remote branch is gone for everybody. The current branch cannot be deleted.

While a switch is not possible, the button is disabled, and the reason is above it. If files are in the way, click the row with their names to see all of them. The most common ones are files that are not saved, and changes that are not committed.
Commit or stash those first, and the button works. If git still refuses, a window says why, and nothing changes. New files that git does not know yet only matter if the other branch has a file in the same place.

## Zoom

In the standalone apps, these keys change the size of everything in the window:

| macOS | Linux, Windows | Result |
|---|---|---|
| Cmd++ | Ctrl++ | Zoom in |
| Cmd+- | Ctrl+- | Zoom out |
| Cmd+0 | Ctrl+0 | Back to the normal size |

The window keeps its size. The zoom is not kept after you quit. In another terminal, use that
terminal's own zoom keys.

## File tree

The first row is the project folder. Close it to hide everything else.

With the mouse:

| Action | Result |
|---|---|
| Click a file | Select it and open it in a peek tab |
| Click a folder | Select it |
| Cmd+click (macOS), Ctrl+click | Add the row to the selection, or remove it |
| Shift+click | Select the range from the last row you clicked |
| Click empty space | Clear the selection |
| Click ▸ or ▾ | Open or close the folder |
| Double-click | Open the file in a regular tab, or open or close the folder |
| Right-click | Open the context menu |

With the keyboard, while the panel has focus and shows the tree:

| Key | Result |
|---|---|
| Up, Down | Move the cursor |
| Home, End | Move the cursor to the first or last row |
| Enter | Open the file in a regular tab, or open or close the folder |
| Space | Add the cursor's row to the selection, or remove it |
| Shift+Up, Shift+Down | Extend the selection, or shrink it |
| Shift+Home, Shift+End | Extend the selection to the first or last row |
| Cmd+A (macOS), Ctrl+A | Select every visible row |
| Escape | Clear the selection |

On macOS, Ctrl also works for clicks and for A, because terminals keep some of the Cmd keys for
themselves. In iTerm2, Cmd+click on a file in the folder you started from opens it in another app.
To give these clicks to Oberon, turn off **Settings → Pointer → General → "Cmd-click opens
filenames/URLs"**.

### New file or folder

Right-click a folder, point at **New** and choose **File** or **Folder**. With the keyboard, use Right or Enter to open that menu and
Left to close it. A window shows the folder that the item will be in. Type the name and press **Create**, or **Abort** to create nothing.

- The item is created on your disk at once, a file without any content. The tree opens the folder and selects the item.
- To create something at the top, right-click the open folder itself, the first row.
- Oberon never replaces another file or folder. If the name exists or is not allowed, or the system refuses, the window says so.
- **New** is not offered for files, or while several items are selected.

### Delete

Right-click a file, a folder or a selection and choose **Delete**. A window lists everything that would go, also the whole content of
folders. Scroll it with the wheel or its scrollbars. **Delete** moves the items to the Trash, or the Recycle Bin on Windows, and
**Abort** leaves everything as it is.

- To get something back, restore it from the Trash. Oberon has no undo for it.
- A link is deleted without what it points to.
- Tabs of deleted files close. Tabs with unsaved changes stay open, and the window names them.
- If something cannot be moved to the Trash, it stays where it is, and the window says what is left and why.
- The open folder itself cannot be deleted. **Delete** is not offered while it is part of the selection, such as after Cmd+A or Ctrl+A.
- On Linux, this needs `gio`, which most desktops have.

### Rename

Right-click a file or folder and choose **Rename**. A window shows the item and its path in the open folder. Type the new name and press
**Rename**, or **Abort** to leave everything as it is. This changes the item on your disk at once, and there is no undo for it.

- Oberon never replaces another file or folder. If the name exists or is not allowed, or the system refuses, the window says so.
- Tabs of the file, or of files in the folder, stay open with their text, also if you changed it.
- Only one item can be renamed at a time, and not the open folder itself.
- Places that mention the old name, such as imports, are not changed.

### Info

Right-click a file or folder and choose **Info**. A window shows its icon, name and type, and:

- **Location**: the folder it is in.
- **Size**: for a folder, the sum of everything in it, also of hidden files. Large folders take a moment, and the numbers grow meanwhile.
- **Contains**: how many files and folders are in a folder, at any depth.
- **Dimensions**: the width and height of a picture.
- **Points to**: the target of a link.
- **Changed**, **Created** and **Permissions**. Windows only tells whether a file is read-only.

Click **▸ Contributors** to see who committed to the file, or to anything in the folder, according to git: the number of commits and the date of the
last one. The people with the most commits come first. Click it again to hide the list.

**Info** is not offered while several items are selected. The window shows the item as it was when you opened it. **Close** closes it.

Files with git changes have a color and the same letter as in [Version control](#version-control), and folders with such files a color.
That is about what is saved on the disk. Changes that you have not saved yet only show as ● on the tab.

The cursor's row has blue text, unless it is selected and has git changes. Selected rows have a raised background. Files that git
ignores are dimmed, and `.git`, `.svn` and `.hg` are hidden. The tree updates when
files change on disk.

## Code editor

Each file opens in its own tab. Click a tab to switch to it. Click the × of a tab
to close it. The file tree selects the file of the tab you switch to, opens the folders
above it and scrolls to it. A tab remembers its scroll position and caret until it is closed.

Scrolling does not move the caret. The view goes back to the caret when you type,
paste or press a key the editor handles.

Point at a bracket, one of `()`, `[]` and `{}`, or place the caret next to it to highlight it with its partner. Tag names work the
same way.

### Save

| | macOS | Linux | Windows |
|---|---|---|---|
| Save | Cmd+S | Ctrl+S | Ctrl+S |
| Save All | Option+Cmd+S | only in the menu | Ctrl+K, then S |

These are the keys of VS Code. Both are also in the **File** menu. Terminals on macOS such as iTerm2 may keep the keys with Cmd for themselves. Use Ctrl+S and
Ctrl+Option+S there.

The right end of a tab shows **●** while its file has unsaved changes. Point at the dot to get the × for closing. Undoing back to the saved text removes the dot.
If the file has git changes, its name is colored and followed by the same letter as in [Version control](#version-control).

- **Quitting, closing a tab or opening another folder** with unsaved changes opens a window with the files. Scroll it if there are many. **Save all**
  saves them and goes on, **Don't save** goes on without them, and **Abort** goes back.
- In the apps, the close button of the window asks too. On macOS, so do **Quit** in the Dock, logging out and shutting down. The last two stop the logout or shutdown, so start it again afterwards.
- **In other terminals, closing the window or tab does not ask**, and unsaved changes are lost. In iTerm2 that is what Cmd+W does.
- If another program changed a file after you opened it, Oberon asks before it overwrites the file.
- If a file cannot be saved, a window says why. Your text stays in the tab.
- Line breaks, permissions and everything else about the file stay as they were.

### Undo and redo

| | macOS | Linux, Windows |
|---|---|---|
| Undo | Cmd+Z | Ctrl+Z |
| Redo | Shift+Cmd+Z | Ctrl+Y or Ctrl+Shift+Z |

These are the keys of VS Code. Most terminals on macOS, such as iTerm2, keep Cmd+Z for themselves. Use Ctrl+Z and Ctrl+Shift+Z
there. If Ctrl+Shift+Z undoes instead, use Ctrl+Y.

Each tab has its own history, which lasts until you close the tab. Typing is undone word by word.
Both are also in the **Edit** menu. They work the same in
the search fields and in the agent's input, where the history ends when you send the text.

### Indent

- **Tab** indents at the caret. With several lines selected, it indents all of them, and they stay selected.
- **Shift+Tab** moves the line of the caret, or all selected lines, back.
- **Enter** keeps the indentation in the new line. Behind an opening bracket or tag, the new line goes one step further in, and a closing one right
  behind the caret moves to a line of its own.
- A closing bracket or tag that you type at the start of a line moves back to where its block starts.

Oberon uses the indentation of the file, which is tabs or a number of spaces. In files without any, it is four spaces.
While the list of [suggestions](#suggestions) is open, Tab inserts an entry instead, and Shift+Tab does nothing. Close the list with Escape to indent.

### Cut, copy and paste

| | macOS | Linux, Windows |
|---|---|---|
| Cut | Cmd+X | Ctrl+X |
| Copy | Cmd+C | Ctrl+C |
| Paste | Cmd+V | Ctrl+V |
| Select all | Cmd+A | Ctrl+A |

These work in the code editor, the search fields and the agent's input, and are in the **Edit** menu too. Right-click a text for the same
entries. You can also select text in the agent's output and copy it.

Terminals such as iTerm2 may keep the keys with Cmd for themselves. The same keys with Ctrl always work on macOS too.
On Windows, Shift+Delete, Ctrl+Insert and Shift+Insert also cut, copy and paste. On Linux, Shift+Insert pastes.

As in VS Code, Cut and Copy take the whole line if nothing is selected, and Paste adds it above the current line. Search fields
need a selection. Files and folders cannot be copied.

### Folding

A ▾ left of a line number means that a block starts in this line: code in brackets, an element, a comment, indented lines, or a
section in Markdown. Click it to hide the block, and ▸ to show it again. A click on the ⋯ behind the line shows it too.

| Keys | Effect |
|---|---|
| Ctrl+Option+[ on macOS, Ctrl+Shift+[ elsewhere | Fold the block around the caret. Again for the block around that one |
| Ctrl+Option+] on macOS, Ctrl+Shift+] elsewhere | Show the folded block of this line again |

On macOS, Cmd works instead of Ctrl if your terminal passes it on. Some terminals do not report these keys.

Folding never changes the file. Hidden lines are still saved, searched, and copied with a selection around them. A block opens by itself
when you change its hidden lines, or jump into them. A tab remembers its folded blocks until it is closed.

### Pictures

PNG, JPEG, GIF, WebP, SVG, AVIF, ICO and BMP files open as a picture. The row above it has these buttons, and shows the size in pixels, the format and the
size of the file:

| Button | Result |
|---|---|
| − and + | Make the picture smaller or larger |
| fit | Fit it into the panel again. Small pictures are enlarged |
| edit text | Only for SVG: shows the text, which you can edit and save as usual. **show picture** goes back, also with unsaved changes |

[Scroll](#scrolling) a picture that is larger than the panel. Squares behind it mean that the picture is transparent there.

A terminal without inline images shows pictures coarsely, with colored blocks.

### Peek tabs

A tab with an italic title is a peek tab, for a quick look at a file. It opens when you click a
file in the tree or go to a definition. It closes as soon as another tab is selected, and the
folders that were opened to show it in the tree close too.

To keep it, double-click its title, double-click the file in the tree, or edit the text.

### Links

In Markdown files, web and mail addresses have their own color. Point at one and it turns
orange. Hold Ctrl, or Cmd on macOS, and it is also underlined. A click then opens it in the browser or mail
app. Links to files, such as `docs/a.md`, cannot be opened.

Some terminals only report the key together with the mouse. There the underline appears
once the pointer moves. Ctrl+click works on macOS too. For that, enable in iTerm2
**Settings → Pointer → "Ctrl-click reported to apps, does not open menu"**.

### Go to definition

In TypeScript and JavaScript files, including JSX, and in Vue, Svelte, Astro and MDX files, hold Ctrl, or Cmd on macOS, and point at a function,
component, type, variable or import. If Oberon knows where it is defined, it is underlined.
A click then opens that file in a peek tab, or switches to its tab, and puts the caret on the
definition. The first time takes a moment.

This also works in the templates of components, and on the name of a component, which opens its file.

For packages, this is usually the file that describes their types (`.d.ts`).

### Info about names

Rest the pointer on a name for a second to see what it is: the definition of a function with its parameters and description, or the type of a variable.
It works in the same files as [Go to definition](#go-to-definition), and also while the editor does not have the focus.

The description comes from the doc comment (`/** ... */`) above the definition. Move the pointer onto the box to scroll a long one. It closes when the
pointer leaves, or at any key. Components only show their name, without their props.

### Suggestions

While you type, a list below the caret suggests what can come next. The right side of an entry says what it is, or the file or package that it is
imported from.

| Key | Effect |
|---|---|
| Up, Down, Page Up, Page Down | Choose an entry |
| Tab or Enter | Insert it. A click does the same |
| Escape | Close the list |
| Ctrl+Space | Open it without typing. On macOS, also Option+Escape or Cmd+I |

macOS keeps Ctrl+Space for itself if you use it to switch between keyboard layouts.

- In TypeScript, JavaScript, Vue, Svelte, Astro and MDX, the suggestions know your code: variables, functions, members behind a dot, props in JSX,
  and files in imports. If a name comes from another file, the import is added for you. Undo takes back both. The first time takes a moment.
- If your project uses several frameworks, a file only gets imports from the packages of its own, such as no `vue` in a Svelte file. Astro and MDX get all.
- In other languages, you get the words of your open files in the same language.
- In Markdown and plain text, the list only opens with Ctrl+Space.
- Install the packages of your project first, for example with `bun install`. Without them, nothing that comes from a package is suggested,
  such as `$state` in Svelte.
- To get names from files that are not open, the project needs a `tsconfig.json` or `jsconfig.json`.

## Scrolling

Both panels scroll the same way:

- Mouse wheel for up and down.
- Shift + wheel, or a sideways swipe, for left and right.
- The scrollbars: drag the thumb, click the track, or hold an arrow.

A scrollbar is hidden when everything fits.

In the editor, dragging a selection to an edge of the text also scrolls that way, for as
long as the button is held.

## Menus

Click **File** or **Edit** at the top left. The menus show the key commands next to their entries.
The rest of the app is dimmed while a menu or a tooltip is open, but not for the info about a name in the editor.

- **Open Folder** (Ctrl+O, in the macOS app also Cmd+O) shows the system's folder picker, closes all tabs and opens the
  chosen folder. It asks first if there are unsaved changes. It works on macOS and Windows, and on Linux with `zenity` installed.
- **Save** and **Save All** write your changes to the disk, see [Save](#save).
- **Exit** (Cmd+W on macOS, Ctrl+W elsewhere) quits.
- **Undo** and **Redo**, in the Edit menu, change the text you are typing in: the active tab, a search field, or the input in agent mode.
  See [Undo and redo](#undo-and-redo) for their keys.
- **Cut**, **Copy**, **Paste** and **Select All**, in the Edit menu, work on the text that has the focus. See
  [Cut, copy and paste](#cut-copy-and-paste).

Left and Right switch between the two menus. Use Up, Down, Enter and Escape, or the mouse. Terminals such as iTerm2 keep Cmd+O for
themselves, so the menu shows Ctrl+O there.

## Windows with a question

They work with the mouse or the keyboard. The element that gets the keys is orange.

| Key | What it does |
|---|---|
| Tab, Shift+Tab or the arrow keys | Go to another button or element |
| Enter or Space | Press it |
| Enter in a text field or a list of branches | Press the main button, such as Create or Switch |
| Up, Down | Scroll a long list of files, or select a branch |
| Tab or Right in a list of branches | Go to the buttons of the selected branch, such as pull and push |
| Delete or Backspace in a list of branches | Ask to delete the selected branch |
| Escape | Abort, or close the window |

The button that is orange at first is the most likely one, such as Save. If the other button cannot be undone, it is Abort. Questions of the agent start with Deny, and wait until you stop typing.

## Current limits

- Agent mode has one conversation at a time. You cannot open an earlier one.
- File search cannot replace text, and shows the first 10,000 results at most.
- Version control only shows changes. You cannot stage, commit or undo them there.
- A crash loses unsaved changes without a question. So does closing the window of another terminal, and logging out or shutting down on Windows and Linux.
- Only UTF-8 files can be saved. Others open with wrong characters, and saving them is refused.
- There is no Save As.
- Suggestions show no documentation or types yet. Rest the pointer on a name for that. In Vue, Svelte, Astro and MDX, names of tags and attributes are not suggested.
- Animated pictures do not move. Only SVG files can be edited, and other files that they link to are missing in the picture.
- AVIF pictures do not work on Linux. On Windows, they need the AV1 Video Extension from the Microsoft Store.
- An open tab does not pick up changes made to its file by another program or the agent. Close and open it again to see them.
- A file that cannot be read opens as an empty tab, which cannot be saved.
- The entries of the file tree's context menu except New, Rename, Delete and Info (Open, Move) only close the menu.
- While the tree has focus, a key used in the File or Edit menu also reaches the tree: Enter
  opens the item under the cursor, and Escape clears the selection.
- The tree has no key for scrolling sideways.
