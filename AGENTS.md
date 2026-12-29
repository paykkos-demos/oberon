# Agent instructions

## Read the docs first

**Before touching any code in this repo, read the matching doc under `docs/`** —
the docs are the authoritative description of the custom approaches, and they
describe what the code actually does. The docs, and what each covers:

- `docs/code-editor-panel.md` — the code editor panel's **scrollbars**,
  **sticky line-number gutter**, and **focus** state.
- `docs/file-tree-panel.md` — the file tree panel's **rows**, **selection &
  cursor** channels, **focus** state, and **native** scrollbar.
- `docs/markdown-highlighting.md` — how **Markdown** buffers are tokenized: code
  blocks in their own language, wrapped text, tables.
- `docs/icons.md` — the **Seti icon pipeline**: file-type icons resolved from the
  `seti-ui` SVGs and rasterized to PNG via `@resvg/resvg-js`.

If a change touches a custom approach, read its doc **and** update the doc in the
same change, so the docs always describe what the code actually does.

## Project notes: the panels (code editor & file tree)

The app is built on **OpenTUI** (`@opentui/core` / `@opentui/react`). The editor
view is composed of two panels. Read this before touching them.

### State architecture: Zustand is the single source of truth
- All **shared, persistent** state lives in Zustand stores under `src/store/` —
  one store per concern, and nothing else. A component never keeps a private copy
  of shared state; it reads it from the store and writes it through the store's
  action.
- The stores, and what each owns:
  - `src/store/view.ts` — which top-level view is mounted (`"welcome"` /
    `"code-tree"`), and the `navigate` action.
  - `src/store/focus.ts` — which panel holds focus (`"tree"` / `"editor"`), and
    the `setFocus` action.
  - `src/store/tree.ts` — the file tree's live contents: which directories are
    open, each directory's cached children, and the `fs.watch` lifecycle. Exposed
    to consumers through the `src/utils/fs-tree.ts` adapter.
  - `src/store/editor.ts` — the editor buffer's content and filetype, and the
    `setContent` / `setFiletype` actions.
  - `src/store/repaint.ts` — the repaint token (a counter bumped on a settled
    resize), exposed through the `src/utils/repaint.ts` adapter.
- **Transient** interaction state — a hover, a scroll mirror, a double-click
  timer, a scrollbar's own geometry — stays local to the component that uses it.
  Only state that is shared across components, or that must survive a re-render,
  goes into a store.
- A view (`CodeTreeView`) or the root (`App`) reads from the stores and passes
  state down to each panel as props. The panels stay props-driven: they subscribe
  directly only to the repaint token (via `useRepaintToken`), and report mouse
  interaction upward through their `onSelect` / `onToggle` callbacks.

### Focus & mouse interaction
- Focus is owned by the **focus store** (`src/store/focus.ts`), read by the view
  (`src/components/views/CodeTreeView.tsx`), not by the panels: exactly one panel
  is focused at a time (`PanelId = "tree" | "editor"`, default `"tree"`).
- **The app owns focus; OpenTUI's focus API does not.** There is no native
  per-node focus manager to lean on, and panels must never call into one. The
  focus store is the single source of truth, and the *only* writer to it is a
  panel's `onSelect` callback turning into the store's `setFocus` action.
- Each panel (`CodeEditorPanel`, `FileTreePanel`) only *renders* focus state from
  a `focused` prop and reports mouse interaction upward via an `onSelect`
  callback. **Any mouse interaction (click, scroll) on a panel gives it focus** —
  the view turns that into a focus change via the focus store's `setFocus`.
- **Overlays never steal focus.** The menu bar and the context menu are modal
  overlays, not panels: they are not part of the focus model, and their clicks
  must never change the focus store or the `focused` prop of any panel. A panel
  that was focused before an overlay opened stays focused while the overlay is
  up, and when the overlay closes. Only a click that lands on a panel itself
  (its `onSelect`) may change focus.
- Visual states: focused = highlight border (`palette.highlight`), raised surface
  (`palette.surfaceFocus`), bright title/text (`palette.text`); unfocused = dim
  border (`palette.borderDim`), flat panel background (`palette.panel`), dim
  title/text (`palette.textDim`).

### Hover on mouse-interactive things
- **Every mouse-interactive element carries a hover effect**, the same way a
  desktop menu highlights the option under the pointer: a hovered option is
  painted on the raised hover surface (`palette.surfaceHover`) with a bright
  label (`palette.text`), and an idle one on the flat surface
  (`palette.panel` / the dropdown's own surface) with a dim label
  (`palette.textDim`). This applies to the menu bar's title, the dropdown's
  options, the tab bar's tabs, and the panels' own chrome.
- The hover state is **local** to the component that renders the element (a
  `useState` flag toggled by `onMouseOver` / `onMouseOut`), the same transient
  interaction state a scroll mirror or a double-click timer is — it is not shared
  state, so it never goes into a store. (The one exception is the dropdown's
  highlight, which *is* shared, because the keyboard and the pointer drive one
  highlighted option; that lives in the menu-bar store.)
- An element's "active" / "open" state wins over a hover, so the thing the user
  is acting on stays the most raised thing on screen even while the pointer rests
  on an inactive one (the active tab, the open menu's title).
- A **scrollbar's** thumb and arrows have no surface to raise, so the hovered part
  takes `palette.highlight` instead, in both panels and in both focus states.

### Code editor (`src/components/ui-elements/CodeEditorPanel.tsx`)
- Uses OpenTUI's `<textarea>` (native `TextareaRenderable`), which renders raw
  text and does **not** highlight on its own. All syntax highlighting is
  injected by this panel.
- Highlighting: the panel owns a `ts-syntax-highlighter` instance; on every
  content change (debounced, `DEBOUNCE_MS = 150`) it re-tokenizes the whole
  buffer and paints each token through a `SyntaxStyle` built from
  `src/syntax.ts` (`syntaxStyles`), mapped to ids via `src/token-style.ts`
  (`tokenStyleId`).
- Scrollbars are OpenTUI's **native** `ScrollBarRenderable` (`<scroll-bar>`), one per
  axis, the same component the file tree's `<scrollbox>` uses. Do not hand-draw
  tracks; the one exception is `paintSlim`, a paint hook that redraws the horizontal
  bar at half height to match the vertical one. The native textarea exposes no "scrolled" event, so the panel **polls** its
  viewport on a shared animation tick (`SCROLL_POLL_FPS = 30`) and copies it into the
  bars; a bar's `onChange` scrolls the editor. A bar hides itself when its axis fits.
- The arrow buttons (▲▼◀▶) are visible in **both** focus states: accent when focused,
  `palette.textDim` when unfocused — never the same tone as the track.
- **Scrolling is decoupled from the caret** by `IndependentScrollEditor`
  (`src/components/ui-elements/IndependentScrollEditor.ts`), a subclass of OpenTUI's
  `TextareaRenderable`, and it exists only for this editor. The stock textarea couples
  the two — its scroll handler always calls `setViewport(..., moveCursor = true)`,
  dragging the caret along, and nudges the caret toward the edge via
  `_keepCursorOutside`. This subclass rewrites only that policy: every `setViewport` it
  makes passes `moveCursor = false` and it drops both nudges, so the viewport moves and
  the caret does not. **The component's purpose is control:** it lets the editor decide,
  per interaction, when to scroll *with* the caret in mind and when *not* — pointer-
  driven scrolling (wheel, track/thumb drag, arrow press) moves the window over the
  document while the caret stays anchored to its document position, while caret-driven
  interactions (typing, cursor movement, selection dragging) keep the caret visible. The
  scrollbars scroll through its `scrollAxisTo`, never through `setViewport` directly.
  After any wheel or scrollbar scroll it holds the viewport until the next key, paste,
  click in the text, or tab switch. The caret-independent scroll *policy* lives in the
  renderable, so the panel never
  re-derives a caret-coupled scroll of its own.
- **When no file is open there is nothing to edit, so the editor renders empty.**
  With no active tab the panel shows an empty, dimmed surface — no gutter, no
  tracks, no textarea — rather than an empty `<textarea>` waiting for input. The
  empty state is decided by the view (`activePath === null`), and the panel's
  chrome (the tab bar) still renders so the editor's frame stays intact.

### File tree (`src/components/ui-elements/FileTreePanel.tsx`)
- Same focus-state pattern: `focused` prop in, `onSelect` out.
- Names are never truncated; the tree scrolls on both axes. Each name sets its own
  `minWidth`, because the native text is never measured wider than the visible area.

### Menu bar (`src/components/ui-elements/MenuBar.tsx`)
- A one-row strip at the top of the app, above the views, carrying the "File"
  menu. It is **hidden on the welcome view** and shown only on the code-tree
  view, so the strip only appears once there is a workspace to act on.
- The strip's state — whether the dropdown is open, which option is highlighted
  — lives in the **menu-bar store** (`src/store/menu-bar.ts`), the single source
  of truth, the same way every other piece of shared state does. The element is
  fully props/store-driven and only renders state; the parent (`App`) owns the
  global key handler and decides what each interaction means.
- The dropdown is a **modal overlay**: while it is open it owns the keyboard, so
  the app's global key handler routes the arrows, Enter, and Escape to it and no
  key reaches the panels beneath. The strip and the dropdown both carry a hover
  effect on the option under the pointer (see "Hover on mouse-interactive
  things" above).
- The menu is **not a panel and not part of the focus model**: a click on the
  strip or on a dropdown option must never change the focus store or the
  `focused` prop of any panel. A panel that was focused before the menu opened
  stays focused while the menu is up and when it closes.
- "Open Folder" opens the OS-native folder picker; a chosen folder changes the
  workspace root and closes all tabs (the tabs belong to the folder being left).
  "Exit" routes to the existing `onExit` / shutdown path.

### Terminal resize — a resize must never destroy panel state
- **A terminal resize re-lays-out and repaints; it never re-mounts.** OpenTUI
  owns resize end to end: on a size change the renderer re-lays-out the whole
  renderable tree (every `<box>`, `<text>`, `<textarea>` and `<image>` is told
  its new geometry and its frame buffer is resized) and repaints. None of that
  touches React, so all component state — a scrolled editor, an edited buffer, an
  open folder in the tree, which panel has focus — survives a resize untouched.
- Do **not** subscribe to resize in order to rebuild or remount views, and do
  not key a view off a resize counter. That is what an earlier revision did and
  it threw away all panel state; it was reverted. `src/App.tsx` renders the
  active view straight from the view store's state with no resize-driven key, and
  that is the pattern to keep.
- The library's native resize path needs no help from app code: the renderables
  re-read the terminal geometry on every render pass, so icons, text and scroll
  position all adapt to the new size on their own.

### Shared modules
- `src/store/` — the Zustand stores (see "State architecture" above), the single
  source of truth for all shared, persistent state.
- `src/utils/fs-tree.ts` / `src/utils/repaint.ts` — thin adapters that re-export
  the tree and repaint stores' public API, so consumers keep importing from the
  same path they always have.
- `src/components/ui-elements/scroll-bar.ts` — the colors and thumb geometry of both
  panels' scrollbars.
- `src/theme.ts` — the `palette` (Tokyo Night), single source of truth for all
  panel colors.
- `src/syntax.ts` — the style table the highlighter paints with.
- `src/tokenize.ts` — turns a buffer into tokens; corrects the highlighter's output
  for Markdown.
- `src/token-style.ts` — maps a tokenizer token to a style id: by token type for
  code, by scope for Markdown (whose tokens all have the type `text`).

## Documentation: keep the docs up to date

The repo keeps design docs for its **custom approaches** under `docs/`. Whenever
you choose — or change — a custom approach (building something by hand instead of
using the native/stock component), **write or update the matching doc in the same
change**, so the docs always describe what the code actually does. A custom
approach without a doc is incomplete work.

Current custom approaches and their docs:
- `docs/code-editor-panel.md` — the code editor panel's **caret-independent
  scrolling**, **sticky line-number gutter**, **focus** state, and how the native
  scrollbars are wired to a `<textarea>` that ships none.
- `docs/file-tree-panel.md` — the file tree panel's **rows**, **selection &
  cursor** channels, **focus** state, and **native** scrollbar. The panel colors
  the native `<scrollbox>`'s scrollbar through `verticalScrollbarOptions`.
- `docs/markdown-highlighting.md` — how **Markdown** buffers are tokenized: code
  blocks in their own language, wrapped text, tables.
- `docs/icons.md` — the **Seti icon pipeline**: file-type icons resolved from the
  `seti-ui` SVGs and rasterized to PNG via `@resvg/resvg-js`.

## Testing

Unit tests live under `test/` and run with `bun test` (the `test` script in
`package.json`). They mount the panels in a headless OpenTUI test renderer, drive
them with mock input devices, and assert on the frame the panel draws — both as
plain text and as colored spans.

**Run the unit tests before proposing a PR.** A change that touches a panel — or
anything the panels depend on (stores, theme, the icon pipeline) — must keep the
suite green. `bun test` must pass before the change is proposed; a PR that breaks
the unit tests is not ready.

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
