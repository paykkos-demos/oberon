# Agent instructions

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
- Each panel (`CodeEditorPanel`, `FileTreePanel`) only *renders* focus state from
  a `focused` prop and reports mouse interaction upward via an `onSelect`
  callback. **Any mouse interaction (click, scroll) on a panel gives it focus** —
  the view turns that into a focus change via the focus store's `setFocus`.
- Visual states: focused = highlight border (`palette.highlight`), raised surface
  (`palette.surfaceFocus`), bright title/text (`palette.text`); unfocused = dim
  border (`palette.borderDim`), flat panel background (`palette.panel`), dim
  title/text (`palette.textDim`).

### Code editor (`src/components/ui-elements/CodeEditorPanel.tsx`)
- Uses OpenTUI's `<textarea>` (native `TextareaRenderable`), which renders raw
  text and does **not** highlight on its own. All syntax highlighting is
  injected by this panel.
- Highlighting: the panel owns a `ts-syntax-highlighter` instance; on every
  content change (debounced, `DEBOUNCE_MS = 150`) it re-tokenizes the whole
  buffer and paints each token through a `SyntaxStyle` built from
  `src/syntax.ts` (`syntaxStyles`), mapped to ids via `src/token-style.ts`
  (`tokenStyleId`).
- Scrollbars are **custom, non-native**: the panel draws its own track/thumb —
  dim track box (`palette.muted`), bright thumb (accent when focused, muted when
  unfocused); vertical track on the right edge, horizontal track on the bottom
  edge. A track is only drawn when that axis can actually scroll (content
  larger than the viewport); an axis that fits shows no strip at all. The
  native textarea exposes no "scrolled" event, so the panel **polls** the
  textarea's viewport on a shared animation tick (`SCROLL_POLL_FPS = 30`) and
  the track is three flex segments whose grow weights are the line/column
  counts (above, visible, below).
- The track's arrow buttons (▲▼◀▶) are visible in **both** focus states: accent
  when focused, `palette.textDim` when unfocused — never the same tone as the
  track, so they can't disappear into the rail.
- Clicking a track jumps the scroll there; mouse coordinates are absolute
  terminal cells, so the track's origin is subtracted.

### File tree (`src/components/ui-elements/FileTreePanel.tsx`)
- Same focus-state pattern: `focused` prop in, `onSelect` out.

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
- `src/theme.ts` — the `palette` (Tokyo Night), single source of truth for all
  panel colors.
- `src/syntax.ts` — the style table the highlighter paints with.
- `src/token-style.ts` — maps a tokenizer token to a style id.

## Git workflow rules

- **Never amend a commit.** When a fix is needed, make a **new commit** on top —
  never rewrite history with `git commit --amend` (or `git reflow`/history
  rewriting of any kind) unless the user explicitly asks for it.
- **Never push to `main` without asking the user first.** Always confirm with the user before running `git push` (to any branch, and especially `main`/`master`).
- Do not commit or push unless the user has asked for it in the current conversation.
- When pushing is approved, prefer feature branches with a PR over pushing directly to `main`.
