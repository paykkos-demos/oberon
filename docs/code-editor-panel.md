# Code editor panel — scrollbars, sticky gutter & focus

`src/components/ui-elements/CodeEditorPanel.tsx` is a bordered, titled pane that
shows a real, editable, syntax-highlighted buffer. It is built on OpenTUI's
`TextareaRenderable`, which ships no scrollbar and no line numbers. The panel adds
OpenTUI's own `ScrollBarRenderable` for each axis and draws the line number gutter
by hand.

This doc explains the focus state, how the scrollbars are wired to the textarea, how
scrolling is kept apart from the caret, and the gutter.

## Focus

The panel has two visual states, decided by the parent via the `focused` prop:

- **focused** — highlight border, raised surface, bright title and text
- **unfocused** — dim border, flat panel background, dim title and text

`focused` is a plain `boolean` prop, and the panel only **renders** that state —
it never owns or mutates it. The single piece of focus state lives in the
**focus store** (`src/store/focus.ts`), a Zustand store that is the source of
truth for which panel holds focus. The view (`CodeTreeView`) reads the store and
hands the panel `focused={focused === "editor"}`, so there is no second copy of
the value to fall out of sync.

Focus is **controlled globally**: exactly one of the two panels is focused at a
time, and giving a panel focus is a single store action. Each panel reports a
mouse interaction (a press, a release, or a wheel) via its `onSelect` callback,
and the view turns that into a focus change — `setFocus("editor")` or
`setFocus("tree")` — so the previously focused panel loses focus. The panel
never decides what a click means on its own; it only reports the gesture.

The `focused` flag drives the whole visual state, one tone per channel:

| Channel | Focused | Unfocused |
|---|---|---|
| Border | `palette.highlight` | `palette.borderDim` |
| Title | `palette.text` | `palette.textDim` |
| Background | `palette.surfaceFocus` | `palette.panel` |
| Code text | `palette.text` | `palette.textDim` |
| Scrollbar thumb | `palette.accent` | `palette.textDim` |
| Scrollbar arrows | `palette.accent` | `palette.textDim` |
| Gutter numbers | `palette.textDim` | `palette.muted` |

The same `focused` flag also decides the scrollbar's thumb, the arrows, and the
gutter's numbers, so the whole panel dims or brightens as one when focus moves
between the tree and the editor. See `docs/file-tree-panel.md` for the other
half of this pattern — the file tree panel renders the same two states from the
same global store.

## The scrollbars

Both scrollbars are OpenTUI's `ScrollBarRenderable`, the component the file tree's
`<scrollbox>` uses. It is registered with `extend` as `<scroll-bar>`. It paints the
track, thumb and arrows, handles clicks and drags, and hides itself when its axis
fits the viewport. The vertical bar is the right edge, the horizontal one the bottom
edge of the content column. The horizontal track has a one-column margin at each end:
▲▼ leave a sliver of their tall cell empty, but ◀▶ fill their narrow one and would
touch the track.

`<textarea>` has no scrollbar and emits no "scrolled" event, so the panel connects
the two:

- **Textarea → bars.** On a shared animation tick (`SCROLL_POLL_FPS = 30`) the panel
  reads the live viewport (`editorView.getViewport()`) and the content size, and sets
  each bar's `scrollSize`, `viewportSize` and `scrollPosition` (`syncBar`). It sets
  them directly, not through React props, so a late render can't push an old position
  back into the editor.
  `syncBar` also corrects the thumb's size. The slider caps its `viewPortSize` to the
  scroll range at the moment it is set and never revisits it, which leaves the thumb
  too small for a file under twice the viewport, or after a tab that fits.
- **Bars → textarea.** A bar's `onChange` calls the renderable's `scrollAxisTo`. The
  bar also fires `onChange` when the tick sets it, so `syncingRef` marks those
  changes and they are ignored.

### Spacing

Each bar has one empty cell at its two ends (`BAR_MARGIN`): left and right of the
horizontal bar, above and below the vertical one. Along its sides a bar touches the
text and the border, so it costs a single row or column.

### The slim horizontal track

A terminal cell is about twice as tall as it is wide, so a full-height horizontal
track looks twice as thick as the vertical one. The panel redraws it at half height:
a `renderAfter` hook on the horizontal bar's slider (`paintSlim`) paints every cell as
`▄`, in the thumb's or the track's color, over the panel's surface. Only the drawing
is custom; the native slider still handles the mouse.

- A paint hook can't read the frame back, so `paintSlim` places the thumb from the
  slider's own `value`, `min`, `max` and `viewPortSize`, with the native formula.
- The thumb moves in whole columns here, not halves: a cell holds two colors, and the
  surface above the bar takes one.

### Interaction

The behavior is the native component's, the same as in the file tree:

- A click on the track jumps there; dragging the thumb scrubs.
- An arrow scrolls half a page, and repeats while it is held down.
- A press on a bar does not clear the text selection.

The bar stops a press from bubbling, so the panel passes an `onMouse` handler to the
arrows and the track, and reports the press through `onSelect` from there.

### Colors

- **Track** is always `palette.muted`.
- **Thumb** and **arrows** are `palette.accent` when focused and `palette.textDim`
  when unfocused, so they never disappear into the track.
- The part **under the pointer** (one arrow, or a thumb) is `palette.highlight`,
  focused or not. The bare track has no hover. A dragged thumb stays highlighted
  until the button is released, even when the pointer leaves the bar.

The `onMouse` handler above also finds the hovered part (`partAt`). The bar's options
color both arrows alike, so an effect sets the color on each part directly. The colors
and the thumb geometry come from `src/components/ui-elements/scroll-bar.ts`, which the
file tree panel shares.

## Scrolling is decoupled from the caret

The stock `<textarea>` couples the viewport to the caret: its scroll handler always
calls `setViewport(..., moveCursor = true)`, dragging the caret along, and nudges
the caret toward the edge via `_keepCursorOutside`. The panel overrides that with
`IndependentScrollEditor` (`src/components/ui-elements/IndependentScrollEditor.ts`),
a subclass of `TextareaRenderable` that exists only for this editor.

### The policy

Every `setViewport` call the renderable makes (wheel, track/thumb drag, arrow
press, tab-switch restore) passes `moveCursor = false`, so the
viewport moves and the caret stays anchored to its document position. Pointer-driven scrolling (wheel, track/thumb
drag, arrow press) moves the window over the document while the caret does not
move; caret-driven interactions (typing, cursor movement, selection dragging) keep
the caret visible.

The decoupling lives in the renderable: the three overrides below, plus the
scrollbar's scroll API and the viewport hold (next section). Nothing else is touched — the native `EditBuffer` and `EditorView`, text layout, wrapping,
measurement, keybindings, mouse selection, clipboard, placeholder, focus and blur
are all inherited from `TextareaRenderable` untouched:

- **`handleScroll`** keeps the base class's offset math and clamping, but every
  `setViewport` call passes `moveCursor = false`, so the viewport moves and the
  caret does not.
- **`onMouseEvent`** runs the same wheel step, but drops the `_keepCursorOutside`
  nudge on both the scroll and the press, so nothing ever pulls the caret. A press
  is left to the selection machinery; it no longer re-anchors the caret.
- **`onUpdate`** calls `super.onUpdate` first so the selection auto-scroll keeps
  running, then layers the caret-visibility sync on top without touching any of it.

### The scroll API and the viewport hold

The panel never moves the viewport for a scrollbar gesture itself. It asks the
renderable:

- **`scrollAxisTo(axis, offset)`** — any scrollbar gesture: a track click, a thumb
  drag or an arrow.
- **`restoreScroll(x, y)`** — the saved position of a tab that becomes active again.

`moveCursor = false` is not enough on its own. On every render the native
`EditorView` scrolls back until the caret is in view, **unless a selection
exists**. A click in the text happens to leave an empty selection behind, but a
freshly opened file has none, so without a hold the view would jump back to the
caret on the next frame. The wheel (`handleScroll`) and the methods above therefore
take the hold themselves.

The hold puts an empty local selection in place. It selects nothing, paints nothing,
and `hasSelection()` stays `false`. It is local, with `followCursor = false`, because
a Shift+arrow selection leaves the native follow-the-caret flag on. A real selection
is put straight back after that flag is cleared, so it survives the scroll.
`onSelectionChanged` re-applies the hold when the renderer clears a selection, as it
does on a press on a tab.

The hold **outlives the gesture**. Ending it on release would send the view straight
back to the caret. It ends when:

- the editor handles a key or a paste, so the view returns to the caret;
- a new selection or a click in the text replaces it;
- the panel loads another tab (`releaseViewport()`).

### Scroll position and caret per tab

When the active tab changes, the panel saves the outgoing tab's offset through
`onScrollOffset` and its caret through `onCaret` (the editor store's `scrollOffsets`
and `carets`). It then loads the incoming buffer, puts the caret back with
`setCursor`, and restores the offset with `restoreScroll`. A tab with nothing saved
opens at the top with the caret at the start. Closing a tab drops both.

The caret goes first and the offset second, because the tab may have been left with
its caret scrolled out of view. The restored offset needs the hold for the same
reason: without it the first render would scroll back to the caret. The
viewport can also change size a tick after the load, when the gutter and the tracks
are laid out for the new file. `restoreScroll` therefore remembers its target and
re-applies it on resize, until the next scroll, handled key, paste or selection.

### The caret-visibility flag

The stock editor paints the caret whenever `showCursor` is on, and when the caret's
line has scrolled out of the visible window it clamps the caret to the viewport
edge, so it never truly disappears — it "sticks" on the edge. The subclass turns
that off.

`showCursor` is a plain boolean on the renderable; its default is `true`. The
setter is a no-op when the value is unchanged, so toggling it never schedules a
render on its own — a frame only repaints when the caret actually crossed the
boundary.

The subclass decides the flag's value every frame from pure geometry. The caret sits
at a logical position — a logical line and a logical column — and the viewport shows
a window over the document: `[offsetX, offsetX + width)` horizontally, `[offsetY,
offsetY + height)` vertically. With `wrapMode = "none"` (what the panel configures)
there is no wrapping, so a visual line is a logical line and the window is exactly
that rectangle. The caret is visible exactly when its position falls inside the
window on **both** axes:

```ts
const { offsetX, offsetY, width, height } = this.editorView.getViewport();
const { row, col } = this.logicalCursor;
const visible =
  row >= offsetY && row < offsetY + height &&
  col >= offsetX && col < offsetX + width;
if (this.showCursor !== visible) {
  this.showCursor = visible;
}
```

Hiding the caret the moment it leaves the window on either axis — vertically, when
its line scrolls out of sight, or horizontally, when its column does — and showing
it again the moment it returns, is what makes the caret behave like a real editor's:
gone when you scroll it out of sight, instead of clinging to the edge.

The full policy — and the reasoning behind it — lives in
`IndependentScrollEditor.ts`'s header comment.

## The sticky line-count gutter

To the left of the code is a fixed-width column that paints the numbers of the
lines currently in view — the **gutter**. It is a `<box>` of per-row `<text>`
elements, one number per visible row, right-aligned, colored one tone dimmer than
the code itself (`palette.textDim` when focused, `palette.muted` when unfocused).

It is **sticky** in the horizontal sense: the gutter is its own column, so a
horizontal scroll moves the code beneath it but never the numbers — the numbers
stay pinned to the left edge. The gutter's width is decided purely by how many
digits the widest line number needs (`gutterDigits` from the total line count,
plus the fixed `GUTTER_PADDING` on each side), so it is stable for a given buffer
and does not jitter as the scroll position crosses a power of ten.

The gutter is drawn from the same read of the viewport, on the same tick, that sets
the scrollbars, so the numbers and the thumbs stay in step.

## Empty state

When no file is open (`activePath === null`) there is nothing to edit, so the
panel drops the textarea, the gutter, and the tracks entirely and shows a dimmed,
empty surface rather than an empty `<textarea>` waiting for input. The tab bar
above still renders, so the editor's frame stays intact.

## Testing

The panel is tested in a headless OpenTUI test renderer (`@opentui/core/testing`),
mounted with `createRoot` and driven through the renderer's mock input devices
(`mockInput`, `mockMouse`) — the same devices a real terminal's keyboard and mouse
would feed the renderable. The suite lives in `test/code-editor-panel.test.tsx`,
and the mount/settle/settled-frame helper in `test/utils/editor-harness.tsx`.

The tests assert on the frame the panel draws — both as plain text
(`captureCharFrame`) and as colored spans (`captureSpans`) — never on React
internals. Every interaction (typing, clicking, scrolling, switching tabs) is
followed by a settle wait of two animation-tick periods plus slack, so the frame
read back is the frame the panel has settled on and no poll tick can fire between
the read and the next change.

The scrollbar tests press, drag and release on the tracks and arrows, and read the
caret from the renderer's cursor state (`caretVisible`).

Two findings shape what the tests can safely assert on:

- The **arrows** (`▲▼◀▶`) are the track's unique marker: no other element in the
  panel draws them, so their presence or absence is an unambiguous signal that a
  track is (or is not) drawn.
- The thumb's solid block (`█`) is **ambiguous**: the tab-bar icon also falls back
  to block glyphs when there is no image protocol, so a `█` in the frame does not
  by itself prove the thumb is drawn. Tests that need to know whether the track is
  present key off the arrows, never off the `█`.