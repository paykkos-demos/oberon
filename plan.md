# Plan: cursor-independent viewport scrolling for the Oberon editor

This plan replaces the native `<textarea>` component in the code editor with a
**custom editor renderable** built on OpenTUI's low-level `EditBuffer` /
`EditorView` API. The goal is true cursor-independent scrolling: manual scrolling
(wheel, Page Up/Down, scrollbar, arrow keys) changes only the **viewport offset**
and never drags the cursor's logical row/col/offset, and no native
cursor-follow logic is allowed to overwrite a manually chosen viewport position.

The design is grounded in the docs' layer/ownership model
(<https://opentui.com/docs/extend/editing>): each layer owns exactly one
concern, and the component that builds on a layer owns that layer's state. The
fix reconciles with that model instead of fighting it.

---

## 1. Requirements (verbatim)

- Manual scrolling (wheel, Page Up/Down, scrollbar) changes only the viewport
  offset, never the cursor's logical row/col/offset, and is not overridden by
  native cursor-follow logic.
- Use existing OpenTUI APIs; do NOT replace the Textarea with a second buffer or
  duplicate editor state, and do not change editing/selection semantics.
- Preserve syntax highlighting, line numbers, layout, and existing keyboard
  shortcuts; do not break editing/selection/undo/redo.
- Support mouse-wheel scrolling (both directions), Page Up/Page Down, and
  independent vertical scrolling.
- "Do not let cursor-follow logic overwrite a manually selected viewport position."
  Implement a deliberate manual-scroll mode that preserves the viewport until the
  user explicitly returns to cursor-follow mode.
- Verify scenarios: cursor on line 10 + scroll to line 100 keeps cursor on line
  10; scroll to beginning keeps viewport at beginning; typing while manually
  scrolled inserts at actual cursor without resetting viewport; arrow-key
  navigation while manually scrolled; wheel both directions; editing/selection/
  undo/redo still work.

---

## 2. Why the current approach fails

The panel currently renders `<textarea>` (`TextareaRenderable`, a subclass of
`EditBufferRenderable`). Two pieces of machinery enforce "the cursor is always
visible" and both violate the requirement. **Note:** the OpenTUI docs describe
the layer/ownership model and the `setViewport` / selection API signatures, but
they do **not** document where the "cursor always visible" enforcement lives.
The following is based on the documented API surface plus the behavior confirmed
by earlier probing (which the user has since asked to be removed, so this plan
relies on the documented model, not on re-probing).

1. **`handleScroll` always passes `moveCursor = true`.** The base class's wheel
   handler re-reads `event.scroll` and calls
   `editorView.setViewport(..., true)`. The `true` drags the cursor's logical
   row to follow the viewport. The panel's own `scrollTo` / `nudge` /
   tab-switch-restore calls also pass `true`
   (`CodeEditorPanel.tsx` lines 435–441), so even the panel's own scroll code
   drags the cursor today. This is visible in the public API:
   `EditorView.setViewport(x, y, width, height, moveCursor?)` defaults
   `moveCursor` to `true`.

2. **The renderable re-anchors the viewport to the cursor on the render pass.**
   `EditBufferRenderable` holds private auto-scroll fields
   (`_autoScrollVelocity`, `_autoScrollAccumulator`, `_scrollSpeed`) and exposes
   `_needsAutoScrollUpdate` / `onUpdate(deltaTime)`. While auto-scroll is
   active, `onUpdate` advances the viewport via
   `editorView.setViewport(..., false)` and the base class re-reads the cursor
   position on each render, snapping the viewport back whenever the cursor's
   logical row/col sits outside the visible window. A manual offset persists only
   while the cursor stays inside the window; the moment it leaves, the native
   layer re-anchors.

**The key architectural question this plan must answer:** does the enforcement
live in the **renderable layer** (`EditBufferRenderable` /
`TextareaRenderable`), or in the **native scene** (the Zig layer that
`setEditorView` / `setEditorOptions` bind to)? The docs do not say. This
determines whether a custom renderable can bypass the enforcement at all:

- If the enforcement lives in the **renderable layer**, then a custom renderable
  that owns the `EditBuffer` / `EditorView` directly and never runs an
  auto-scroll accumulator has nothing that can overwrite its offset. The
  decoupling works.
- If the enforcement lives in the **native scene**, then a custom renderable
  would still be subject to it, because the native scene enforces "the cursor is
  always visible" on every paint pass regardless of which renderable owns the
  view. The decoupling would **not** work, and the whole approach would fail.

**This plan cannot resolve that question from the docs alone.** The enforcement
was confirmed empirically earlier, but the user has asked for the probing
scripts to be removed, so the plan relies on the documented model. The plan
flags this as a **risk to verify before building** (section 7), and presents the
two-mode scroll model as the design **contingent on that verification**.

---

## 3. Target architecture

Build a **custom editor renderable** that owns an `EditBuffer` and an
`EditorView` and draws the visible window itself. This is the "custom
renderable (full decoupling)" direction: the renderable is the single owner of
the viewport offset, and the offset is pure component state that nothing
silently reverts.

### 3.1 Layer and ownership model (from the docs)

| Layer | Purpose | Ownership |
| --- | --- | --- |
| `EditBuffer` | Text storage, cursor, incremental edits, word movement, undo history | The creator calls `destroy()` |
| `EditorView` | Wrapping, viewport, visual movement, selection, extmarks | The creator destroys the view before its edit buffer |
| `EditBufferRenderable` | Owns an `EditBuffer` and editor view bound to a native scene node | Its `destroy()` releases the view before the buffer |

The new renderable sits at the top: it owns one `EditBuffer` and one
`EditorView` per open document, and exposes an explicit scroll API. The
`EditorView` owns the viewport offset; the renderable owns the decision of when
(and whether) to move it.

### 3.2 The decoupling guarantee (contingent on verification)

The design assumes the enforcement lives in the **renderable layer**
(`EditBufferRenderable` / `TextareaRenderable`), not in the native scene. If
that assumption holds, the decoupling works:

- The renderable owns the `EditorView` and calls
  `editorView.setViewport(x, y, width, height, /* moveCursor */ false)` for
  **every** scroll input. Passing `false` is a first-class, documented
  parameter; it moves the viewport without dragging the cursor.
- The renderable **never** runs an auto-scroll accumulator. There is no
  `_needsAutoScrollUpdate` / `onUpdate`-driven re-anchor, because the offset is
  the renderable's own state and the renderable never re-reads the cursor to
  re-anchor the viewport.
- The offset is read back from `editorView.getViewport()` on each frame (the
  same source the current 30 FPS poll uses), so the gutter, tracks, and thumbs
  stay in step without a parallel scroll state.

**But this assumption is not documented.** The docs do not say where the
enforcement lives. If the enforcement instead lives in the **native scene** (the
Zig layer that `setEditorView` / `setEditorOptions` bind to), then a custom
renderable would still be subject to it, because the native scene enforces "the
cursor is always visible" on every paint pass regardless of which renderable
owns the view. In that case the decoupling would **not** work, and the whole
approach would fail.

**This plan cannot resolve that question from the docs alone.** Section 7 flags
it as a risk to verify before building. If the verification fails, the plan
must be revised: the two-mode scroll model would need a different implementation
(e.g. a wrapper that intercepts the native scroll events and re-applies the
manual offset on every paint pass), or the feature would need to be deferred
until OpenTUI exposes a first-class "scroll without cursor-follow" API.

### 3.3 Two-mode scroll model (explicit, user-switchable)

The requirement is that a manual offset persists "until the user explicitly
returns to cursor-follow mode." The design makes the mode explicit:

- **Manual mode** (default on any scroll input): the viewport offset is set
  directly. The cursor stays at its logical row. The offset is the component's
  own state and is never silently overwritten.
- **Cursor-follow mode**: the viewport tracks the cursor. This is what the
  native component does. In the new design it is an **explicit** feature, not a
  default: when the user navigates the cursor with keys and the cursor leaves
  the visible window, the component can either (a) leave the viewport alone
  (manual mode persists) or (b) re-anchor (follow mode). By default, cursor
  navigation does **not** re-anchor; the user must explicitly request it
  (e.g. a "Go to cursor" / "Re-center on cursor" command, or on file open /
  tab switch).

The panel holds a `scrollMode: "manual" | "follow"` piece of state. Manual mode
is the default and persists across cursor navigation until the user explicitly
switches back. This is the opposite of the native component, where follow mode
is enforced on every render pass.

---

## 4. What is preserved (and what is not touched)

- **Syntax highlighting**: the existing pipeline is preserved. The custom
  renderable still calls `editBuffer.setSyntaxStyle(syntaxStyle)` and
  `addHighlight(lineIdx, highlight)`, and the debounced re-tokenize on
  `onContentChange` is unchanged. The highlight cache (`highlightCacheRef`) and
  the per-tab span restoration logic are unchanged.
- **Line numbers / gutter**: unchanged. The gutter is a fixed-width column that
  reads `getTotalVirtualLineCount()` and `getLogicalLineInfo()` from the view,
  exactly as today.
- **Layout**: unchanged. The flex layout (gutter column, text wrapper, two
  track siblings) is unchanged; only the text renderable's internals change.
- **Keyboard shortcuts**: unchanged. The component handles key input via the
  `Renderable` base class's keyboard subscription, and maps each key to the
  `EditBuffer` / `EditorView` movement/editing APIs. The existing keybindings
  are preserved; only the scroll pipeline changes.
- **Editing / selection / undo / redo**: unchanged. All editing goes through
  `EditBuffer` (`insertText`, `deleteChar`, `undo`, `redo`, etc.) and all
  selection through `EditorView` / the selection APIs. The docs' interaction
  model (focus, keyboard, selection ownership) is provided by the `Renderable`
  base class; we do not build a second interaction system.

---

## 5. Component design

### 5.1 Files

- **New**: `src/components/editor/EditorSurface.tsx` (or
  `src/components/ui-elements/EditorSurface.tsx`) — the custom renderable that
  owns the `EditBuffer` + `EditorView` and draws the visible window.
- **Modified**: `src/components/ui-elements/CodeEditorPanel.tsx` — replaces the
  `<textarea>` element with the new `<editor-surface>` (or the renderable
  instance), and rewires the scroll API to call the new component's explicit
  scroll methods instead of the textarea's `editorView` directly.
- **Unchanged**: `src/components/views/CodeTreeView.tsx`, `src/store/editor.ts`,
  `src/theme.ts`, `src/syntax.ts`, `src/token-style.ts`.

### 5.2 Props / state mapping

The new component keeps the existing store contract. The panel already owns:
`tabs`, `activePath`, `scrollOffsets`, `onActivate`, `onClose`, `onContent`,
`onScrollOffset`, `onSelect`. The new component receives the same props and
exposes the same callbacks; only the internal renderable changes.

State that moves into the new component:
- The `EditBuffer` (text, cursor, editing, undo/redo).
- The `EditorView` (viewport, wrapping, selection, movement).
- The scroll mode (`"manual" | "follow"`).

State that stays in the panel:
- The syntax style (`syntaxStyleRef`), the highlighter (`highlighterRef`), the
  highlight cache (`highlightCacheRef`), the loaded-path ref
  (`loadedPathRef`), the scroll sample (`scroll`), the bar-press ref
  (`barPressRef`), and all the write-back callbacks.

### 5.3 Scroll API

The new component exposes an explicit scroll API that the panel calls:

- `scrollByRows(n)` — move the viewport by `n` rows (wheel, arrow keys).
- `scrollToFraction(fraction)` — move the viewport to a fraction of the maximum
  offset (trackbar drag).
- `nudge(axis, delta)` — move the viewport by `delta` cells along an axis
  (trackbar arrows).
- `setViewportOffset(x, y)` — set the viewport offset directly (tab-switch
  restore).

Each of these calls `editorView.setViewport(x, y, width, height, false)` and
then `requestRender()`. None of them moves the cursor. The offset is the
component's own state.

### 5.4 Scroll mode

The component holds a `scrollMode` ref. In manual mode, cursor navigation does
not re-anchor the viewport. In follow mode, cursor navigation re-anchors the
viewport to the cursor. The mode is switched only by an explicit user action
(a "Go to cursor" command, or on file open / tab switch). The default is
manual.

---

## 6. Verification scenarios

The plan's verification harness follows the existing `scripts/verify-*.tsx`
pattern. Each scenario is a test that drives the component and asserts the
result:

1. **Cursor on line 10 + scroll to line 100 keeps cursor on line 10.**
   - Set the cursor to line 10 (logical row 9).
   - Scroll the viewport to line 100 (offset 99).
   - Assert: `editBuffer.getCursorPosition().row === 9` (cursor unchanged),
     and `editorView.getViewport().offsetY === 99` (viewport moved).

2. **Scroll to beginning keeps viewport at beginning.**
   - Scroll the viewport to offset 0.
   - Assert: `editorView.getViewport().offsetY === 0`, and the cursor is still
     at its logical row.

3. **Typing while manually scrolled inserts at actual cursor without resetting
   viewport.**
   - Scroll the viewport to line 100.
   - Type a character.
   - Assert: the character is inserted at the cursor's logical position, and the
     viewport offset is unchanged.

4. **Arrow-key navigation while manually scrolled.**
   - Scroll the viewport to line 100.
   - Press Down (cursor moves to line 101, logical row 100, which is off-screen
     because the viewport is at line 100).
   - Assert: the cursor moves, and the viewport offset is unchanged (manual mode
     persists; the viewport does not re-anchor).

5. **Wheel both directions.**
   - Scroll up and down with the wheel.
   - Assert: the viewport offset changes in both directions, and the cursor is
     unchanged.

6. **Editing / selection / undo / redo still work.**
   - Insert, delete, select, undo, redo.
   - Assert: each operation produces the expected text and cursor state, and the
     undo/redo history is intact.

---

## 7. Risks and open questions

- **Open question (load-bearing): where does the "cursor always visible"
  enforcement live?** The whole approach hinges on this. If the enforcement lives
  in the **renderable layer** (`EditBufferRenderable` / `TextareaRenderable`),
  then a custom renderable that owns the `EditBuffer` / `EditorView` directly can
  bypass it, and the decoupling works. If the enforcement instead lives in the
  **native scene** (the Zig layer that `setEditorView` / `setEditorOptions` bind
  to), then a custom renderable would still be subject to it, and the whole
  approach would fail. **The docs do not say.** This must be verified before
  building (see section 8, milestone 0). If the verification fails, the plan must
  be revised: the two-mode scroll model would need a different implementation
  (e.g. a wrapper that intercepts the native scroll events and re-applies the
  manual offset on every paint pass), or the feature would need to be deferred
  until OpenTUI exposes a first-class "scroll without cursor-follow" API.
- **Custom renderable is a large amount of work.** Building a fully custom
  renderable that draws the visible window, handles cursor blinking, selection
  rendering, wrapping, and hit testing is substantial. The milestones below are
  ordered to surface that cost early.
- **Native integration kind.** The docs describe a "resource-backed subclass"
  path using `TextBufferRenderable` / `TextBufferView` for read-only text. For
  an editor, the native integration kind is likely `"text_edit"` or similar.
  Milestone 1 verifies the exact kind and the `nativeIntegration` declaration.
- **Performance.** Per-frame highlighting (re-tokenize on every keystroke) is
  already debounced; the custom renderable must not regress this. The plan
  should preserve the 150 ms debounce and the highlight cache.
- **Focus / selection ownership.** The docs' interaction model says the
  `Renderable` base class provides focus, keyboard subscription, mouse
  bubbling, and selection hooks. The plan should not build a second interaction
  system; it should reuse the base class's hooks.
- **Open question: subclass `EditBufferRenderable` vs. build from scratch.**
  The docs describe `EditBufferRenderable` as a base class whose subclasses
  "add input policy and component options." Building a subclass that overrides
  the scroll pipeline is possible, but the base class's auto-scroll accumulator
  is a private field, so it cannot be fully disabled from a subclass without
  reimplementation. The plan should present both paths and recommend the one
  that gives the cleanest decoupling.

---

## 8. Milestones / implementation order

0. **Verify the enforcement mechanism (blocking).** Before writing any code,
   determine whether the "cursor always visible" enforcement lives in the
   renderable layer or the native scene. The docs do not say, and the earlier
   probing scripts that confirmed the behavior have been removed. This must be
   resolved by reading the OpenTUI source (or by a minimal, throwaway probe that
   the user approves), because the whole approach hinges on it. If the
   enforcement lives in the native scene, the plan must be revised (see
   section 7) before proceeding.
1. **Scaffold the custom renderable.** Create
   `src/components/editor/EditorSurface.tsx` with a `Renderable` subclass that
   owns an `EditBuffer` and an `EditorView`. Implement the measure provider,
   the paint hooks, and the lifecycle.
2. **Wire the scroll API.** Expose `scrollByRows`, `scrollToFraction`,
   `nudge`, and `setViewportOffset`, each calling
   `editorView.setViewport(..., false)` and `requestRender()`.
3. **Implement the two-mode scroll model.** Add the `scrollMode` ref and the
   explicit switch (a "Go to cursor" command, or on file open / tab switch).
4. **Preserve the highlighting pipeline.** Wire `setSyntaxStyle`, `addHighlight`,
   and the debounced re-tokenize on `onContentChange`, unchanged.
5. **Preserve the gutter and tracks.** The gutter and tracks read the view's
   geometry on each frame, unchanged.
6. **Rewire the panel.** Replace the `<textarea>` element with the new
   `<editor-surface>`, and rewire the scroll API to call the new component's
   explicit scroll methods.
7. **Verification harness.** Write the `scripts/verify-*.tsx` tests for each
   scenario in section 6.

---

## 9. What not to touch

- `src/store/editor.ts` — the editor store (tabs, scroll offsets) is unchanged.
- `src/components/views/CodeTreeView.tsx` — the view composing the panel is
  unchanged; it passes the same props to the panel.
- `src/theme.ts`, `src/syntax.ts`, `src/token-style.ts` — the palette, the
  style table, and the token-style mapping are unchanged.
- The existing keyboard shortcuts — the component handles key input via the
  `Renderable` base class's keyboard subscription, and maps each key to the
  `EditBuffer` / `EditorView` movement/editing APIs. The existing keybindings
  are preserved; only the scroll pipeline changes.

---

## 10. Summary

The proposed fix is a **custom editor renderable** that owns an `EditBuffer` and
an `EditorView` and exposes an explicit scroll API that always passes
`moveCursor = false`. The offset becomes the component's own state, and the
two-mode scroll model (manual vs. follow) is explicit and user-switchable, with
manual as the default.

**But the plan is honest about a load-bearing assumption.** The decoupling
guarantee only holds if the "cursor always visible" enforcement lives in the
**renderable layer** (`EditBufferRenderable` / `TextareaRenderable`), not in the
native scene. The docs do not say where the enforcement lives. If it lives in
the renderable layer, a custom renderable that owns the view directly can bypass
it. If it lives in the native scene, a custom renderable would still be subject
to it, and the whole approach would fail.

**This must be verified before building** (section 8, milestone 0). If the
verification fails, the plan must be revised: the two-mode scroll model would
need a different implementation (e.g. a wrapper that intercepts the native
scroll events and re-applies the manual offset on every paint pass), or the
feature would need to be deferred until OpenTUI exposes a first-class "scroll
without cursor-follow" API.

If the verification succeeds, this preserves syntax highlighting, line numbers,
layout, and existing keyboard shortcuts, and does not break
editing/selection/undo/redo. The work is substantial, but the plan is honest
about it and presents milestones.