# Agent instructions

## Project notes: the panels (code editor & file tree)

The app is built on **OpenTUI** (`@opentui/core` / `@opentui/react`). The editor
view is composed of two panels. Read this before touching them.

### Focus & mouse interaction
- Focus is owned by the **view** (`src/components/views/CodeTreeView.tsx`), not
  the panels: exactly one panel is focused at a time (`PanelId = "tree" | "editor"`,
  default `"tree"`).
- Each panel (`CodeEditorPanel`, `FileTreePanel`) only *renders* focus state from
  a `focused` prop and reports mouse interaction upward via an `onSelect`
  callback. **Any mouse interaction (click, scroll) on a panel gives it focus** —
  the view decides what the click means via `setFocused`.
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
  active view straight from the `view` state with no resize-driven key, and that
  is the pattern to keep.
- The library's native resize path needs no help from app code: the renderables
  re-read the terminal geometry on every render pass, so icons, text and scroll
  position all adapt to the new size on their own.

### Shared modules
- `src/theme.ts` — the `palette` (Tokyo Night), single source of truth for all
  panel colors.
- `src/syntax.ts` — the style table the highlighter paints with.
- `src/token-style.ts` — maps a tokenizer token to a style id.

## Git workflow rules

- **Never push to `main` without asking the user first.** Always confirm with the user before running `git push` (to any branch, and especially `main`/`master`).
- Do not commit or push unless the user has asked for it in the current conversation.
- When pushing is approved, prefer feature branches with a PR over pushing directly to `main`.
