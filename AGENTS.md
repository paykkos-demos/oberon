# Agent instructions

## Read the docs first












**Before touching any code in this repo, read the matching doc under `docs/`.**
`docs/README.md` is the index:

- `docs/architecture.md` — the component tree, the stores, focus, keyboard, resize
  and shutdown.
- `docs/welcome-screen.md` — the first screen, choosing a folder, the recent folders and the `.oberon` folder.
- `docs/code-editor.md` — tabs, saving, caret-independent scrolling, the scrollbars, the
  line-number gutter, folding, indentation, the suggestions and the info about names.
- `docs/pictures.md` — tabs with pictures: the formats, zoom and scrolling, and SVG files as text.
- `docs/navigation-panel.md` — the left panel, its icon tabs and their tooltips.
- `docs/search.md` — searching the text of all files, the search fields and the results.
- `docs/agent-mode.md` — the connection to opencode, choosing a model, the conversation, the output and the input.
- `docs/version-control.md` — reading the git status, and the list of changed files.
- `docs/changes.md` — the read-only tabs with the changes of a file.
- `docs/file-tree.md` — reading and watching folders, selection and cursor, rows and
  scrollbars.
- `docs/syntax-highlighting.md` — tokens, styles and the Markdown corrections.
- `docs/language-server.md` — the TypeScript server behind go to definition, suggestions and the info about names.
- `docs/icons-and-images.md` — file icons and the welcome scene.
- `docs/user-guide.md` — what the app does for its user, and its current limits.
- `docs/standalone-apps.md` — building the apps for each platform, their terminal, and embedded files.
- `docs/development.md` — commands, tests and common changes.

If a change touches a custom approach, read its doc **and** update the doc in the
same change, so the docs always describe what the code actually does.

## Code structure

The app is built on **OpenTUI** (`@opentui/core` / `@opentui/react`). Code is grouped by
feature under `src/`: `agent`, `app`, `changes`, `editor`, `file-tree`, `highlighting`, `icons`, `language`,
`menus`, `navigation`, `pictures`, `search`, `shared`, `version-control`, `welcome`. The file tables in `docs/` say what each file does.

- **Keep files small.** One job per file, under about 150 lines, so a small model can
  read a whole file before changing it. Split along the lines described in
  `docs/development.md`.
- Names tell the kind: `PascalCase.tsx` is a component, `use-*.ts` a hook, `*-store.ts`
  a Zustand store.
- Import from the file that defines a name. Do not add files that only re-export.

## Rules

### Folders
- Nothing reads or watches a folder, or starts a program in it, before the user has chosen it. See `docs/welcome-screen.md`.

### State
- State shared by components, or that must outlive one, lives in a Zustand store, one
  store per concern. A component never keeps its own copy.
- Transient state (hover, drag, timers, scroll mirrors) stays local to the component.
- `NavigationPanel`, `FileTree`, `SearchView`, `ChangesView` and `CodeEditorPanel` are driven by props from
  `CodeTreeView`, `EditorArea` or `SearchTab` and report through callbacks. The only store they may read is the repaint counter.

### Focus
- The focus store is the only source of focus, and only a panel's `onSelect` changes it.
  Do not use OpenTUI's focus API.
- Any click or scroll on a panel focuses it.
- Menus are overlays, not panels. Opening, using or closing one never changes focus.
- While a menu is open, it owns the keyboard.
- Every overlay calls `useOverlay`, so that the rest of the app is dimmed.
- The list of suggestions in the code editor is no menu or overlay: typing goes on, so it neither dims the app nor owns the keyboard.
  The same goes for the info about the name under the pointer.
- A modal is an overlay that only its own buttons close, by a click or a key. Use `Modal` from `src/shared/`, and show it in `Modals`.
- Everything in a modal works with the keyboard too: give new elements `useModalStop`. One button `isCancel`, for Escape. One `isDefault`, which is
  preselected, and never one that loses something for good. See `docs/architecture.md`.

### Colors and hover
- All interface colors come from `palette` in `src/shared/theme.ts`. Focused and
  unfocused colors are listed in `docs/architecture.md`.
- Text needs a contrast of 4.5 to its background, borders and marks 3 (WCAG AA). Add new pairs of colors to `test/theme.test.tsx`.
- Every element that reacts to the mouse has a hover effect: `palette.surfaceHover`
  with `palette.text`. An active or open element keeps its own color instead.
- An icon under the pointer, and the label that belongs to it, take `palette.highlight` instead of `palette.text`, through `iconColor`. Drawn icons
  (`ButtonIcon`) grow too. A button that deletes takes `gitDeleted`.
- A scrollbar's hovered thumb or arrow takes `palette.highlight`, in both focus states.
  Without hover, thumbs and arrows never share the track's color.
- The mouse pointer follows one rule, set with the refs in `src/shared/mouse-pointer.ts`: a hand over
  everything that can be clicked, a resize pointer over the borders where two panels meet, a text pointer inside the code
  editor and text fields, and the regular arrow elsewhere, also over file and folder rows. New elements follow it too.
- In the navigation panel, a button with a row of its own is centered in it.
- Every scrolling panel uses `ScrollArea` from `src/shared/`, so all scrollbars look the same and
  fill the whole side of the panel, without empty cells at the ends. Do not use the bars of a `<scrollbox>`.

### Code editor
- Pointer scrolling (wheel, scrollbars) never moves the caret. Typing, caret movement
  and selecting keep the caret visible. This policy lives in `IndependentScrollEditor`.
- Scroll through `scrollAxisTo` or `restoreScroll`, never through `setViewport`.
- Use OpenTUI's scrollbars. Do not draw your own; only the slim horizontal track and
  hover colors are painted by hand.
- Folded blocks only hide lines from the view, never from the text. Convert between rows and lines with `lineAt` and `rowOf`.
- With no open file, show the empty state and mount no text element.

### File tree
- Names are never truncated. The tree scrolls on both axes.

### Menu bar
- It is hidden on the welcome view.
- Menu entries, also in context menus, show their key command. Only name keys that work.
- Open Folder changes the root and closes all tabs. Exit uses the normal shutdown.

### Terminal resize
- A resize must never remount a view or lose panel state. Do not key a view off the
  terminal size. Only icons need help, through the repaint counter.

## Documentation: keep the docs up to date

The repo keeps design docs for its **custom approaches** under `docs/`. Whenever
you choose — or change — a custom approach (building something by hand instead of
using the native/stock component), **write or update the matching doc in the same
change**, so the docs always describe what the code actually does. A custom
approach without a doc is incomplete work.

## Linting

**Run `bun lint` before every commit and fix everything it reports**, warnings included.
Start with `bun lint --fix`. Do not turn off a rule, in `bunfig.toml` or in a comment,
unless the user agrees. It needs Bun 1.5 or newer.

## Testing

Unit tests live under `test/` and run with `bun test` (the `test` script in
`package.json`). They mount the panels in a headless OpenTUI test renderer, drive
them with mock input devices, and assert on the frame the panel draws — both as
plain text and as colored spans.

**Run the unit tests before proposing a PR.** A change that touches a panel — or
anything the panels depend on (stores, theme, the icon pipeline) — must keep the
suite green. `bun test` and `bun lint` must pass before the change is proposed; a PR
that breaks either is not ready.

## Git workflow rules

- **Never amend a commit.** When a fix is needed, make a **new commit** on top —
  never rewrite history with `git commit --amend` (or `git reflow`/history
  rewriting of any kind) unless the user explicitly asks for it.
- **An explicit user request to "commit and push" is itself the approval — act on it
  directly.** Stage, commit, and push without asking for confirmation again, and
  without hesitation. Do not open a PR unless the user asks for one.
- Do not commit or push unless the user has asked for it in the current conversation.
- Never push to `main`/`master` directly; always push to a feature branch and let the
  user open the PR.
