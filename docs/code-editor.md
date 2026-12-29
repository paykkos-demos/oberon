# Code editor

| File | Role |
|---|---|
| `CodeEditorPanel.tsx` | Tabs, gutter, scrollbars, highlighting, saved positions |
| `IndependentScrollEditor.ts` | The text element: a `TextareaRenderable` whose scrolling leaves the caret alone |
| `scroll-bar.ts` | Scrollbar colors and thumb geometry, shared with the file tree |
| `TabBar.tsx` | The tabs |

All are in `src/components/ui-elements/`. Without an open file the panel shows
"no file open" and mounts no text element.

## Tabs

One text element serves all tabs. When the active file changes, the panel:

1. saves the old file's scroll position and caret to the editor store,
2. replaces the text,
3. restores the new file's caret, then its scroll position,
4. paints cached highlights if the text has not changed since.

Every edit goes to the store through `onContent`. `close` and `closeAll` drop a file's
text and saved positions.

Tab names are cut at 24 characters. Tabs that do not fit wrap onto another row.

## Scrolling without the caret

OpenTUI's text element keeps the caret in view: its wheel handler moves the caret, and
its native view scrolls back to the caret on every render. `IndependentScrollEditor`
changes both.

- Every `setViewport` call passes `moveCursor = false`.
- The native view stops following the caret while a selection exists. After a scroll,
  the element sets an empty selection to use that rule. This is the **hold**
  (`_applyHold`). A real selection is kept, because it has the same effect.

A handled key, a paste, a click in the text or a tab switch ends the hold, and the
view follows the caret again. The caret is hidden while it is outside the view.

| Method | Use |
|---|---|
| `scrollAxisTo(axis, offset)` | Scroll one axis, clamped to the text. The scrollbars use it |
| `restoreScroll(x, y)` | Restore a saved position. Applied again on resize, because the element may not have its final size yet |
| `releaseViewport()` | End the hold |

Do not call `setViewport` from the panel: the next render would undo it.

## Scrollbars

Both bars are OpenTUI's `ScrollBarRenderable`, registered as `<scroll-bar>`.

The text element has no scroll event, so the panel reads its viewport 30 times a
second and copies it into the bars (`syncBar`). A bar's `onChange` calls
`scrollAxisTo`. `syncingRef` marks the panel's own updates so they do not count as
user scrolling.

Three things are adjusted by hand:

- **Thumb size.** `syncBar` corrects the slider's viewport size, so the thumb matches
  the visible share of the text.
- **Thickness.** `paintSlim` redraws the horizontal track with `▄`, because a full cell
  looks twice as thick as the vertical bar.
- **Hover.** `partAt` finds the arrow or thumb under the pointer, and an effect colors
  that part. A dragged thumb stays highlighted until release.

A bar stops presses from reaching the panel, so its `onMouse` handler also reports
focus.

## Gutter

The line numbers are plain text in a column beside the editor. They are drawn from the
same viewport reading as the scrollbars, for the visible lines only, so they stay in
place when the text scrolls sideways. The column grows with the number of digits. Lines
do not wrap, so one row is always one line.

## Highlighting

A repaint runs 150 ms after the last edit and covers the whole text. See
[Syntax highlighting](syntax-highlighting.md).
