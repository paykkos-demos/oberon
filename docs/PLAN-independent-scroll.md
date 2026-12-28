# Plan — independent scrolling for the editor's custom scrollbars

## Goal

Make the code editor's custom scrollbars (track/thumb drag and arrow nudge) scroll
the viewport **independently of the caret**, matching the working mouse-wheel
behavior. Today the wheel decouples correctly, but the scrollbar path does not.

## Symptom

> The scrollbars work **until the caret comes close to the edge of the viewport.**

Dragging a thumb or pressing an arrow scrolls fine while the caret's line sits
well inside the visible window. As soon as the caret's line approaches the top or
bottom edge of that window, the scrollbar stops tracking the pointer: the native
machinery starts pulling the viewport back toward the caret, so the window and the
caret stay coupled and the drag fights itself.

## Why the two paths diverge

Both paths end in the same call — `editorView.setViewport(..., moveCursor = false)`
plus `requestRender()` — so the scroll math is identical. The divergence is what
**else** runs around that call.

- **Wheel (works).** The event reaches the renderable's own `onMouseEvent`, which
  `IndependentScrollEditor` overrides. The override runs the stock offset math,
  passes `moveCursor = false` on every axis, and **drops the `_keepCursorOutside`
  nudge** that the base class fires on both the scroll and the press. Nothing ever
  pulls the caret, so the window and the caret stay decoupled.

- **Scrollbar (broken).** The strip is a sibling `<box>` of the textarea, owned by
  the panel. Its press/drag/release dispatch through the panel's `onBarMouse` /
  `onArrow` → `scrollTo` / `nudge`, which call `editorView.setViewport(..., false)`
  directly. This path **never goes through the overridden `onMouseEvent`**, so the
  decoupling that the wheel relies on is not in effect here. The native
  caret/viewport-edge machinery (the scroll-margin auto-scroll and the
  keep-cursor-visible behavior) still runs on its own schedule, and when the caret's
  line sits near an edge it re-anchors the viewport to the caret — undoing the
  drag.

## The machinery involved

Three native pieces couple the caret to the viewport, and only one of them is
overridden today:

| Mechanism | Where it lives | Overridden? |
|---|---|---|
| `handleScroll` → `setViewport(..., moveCursor)` | `TextareaRenderable` | **Yes** — `moveCursor = false` |
| `_keepCursorOutside` nudge on scroll/press | `TextareaRenderable.onMouseEvent` | **Yes** — nudge dropped |
| caret/scroll-margin auto-scroll (viewport follows caret near an edge) | `TextareaRenderable.onUpdate` / native `EditorView` | **No** — runs on its own |

The third row is the gap. The panel's scrollbar path bypasses the two overridden
methods, so the un-overridden third mechanism is free to re-engage whenever the
caret's line nears an edge.

## The visibility flag (relevant to the fix)

The caret's own visibility is already a first-class flag on the renderable:
`showCursor` (default `true`). `IndependentScrollEditor` recomputes it every frame
from pure geometry in `_syncCaretVisibility`:

```ts
const { offsetY, height } = this.editorView.getViewport();
const { row } = this.logicalCursor;
const visible = row >= offsetY && row < offsetY + height;
if (this.showCursor !== visible) {
  this.showCursor = visible;
}
```

The flag matters for the fix because the "caret near the edge" condition that
breaks the scrollbar is exactly the condition this geometry already computes. Any
fix that re-decides the caret/viewport relationship must keep this flag in step, or
the caret will reappear (or vanish) at the wrong moment mid-drag.

Note, though, that this geometry currently only covers the **vertical** axis. The
horizontal axis is not checked at all — see the next section.

## The horizontal case

`_syncCaretVisibility` hides the caret when it leaves the visible window
**vertically** — when its line scrolls past the top or bottom edge — but it ignores
the horizontal axis entirely. The horizontal case needs the same treatment: the
caret must also be hidden when it leaves the window horizontally, when its column
scrolls past the left or right edge.

The panel configures `wrapMode = "none"`, so lines can be wider than the viewport
and horizontal scrolling is real: `offsetX` moves the window over the document, and
the caret's column is a position within the line. When the line is scrolled so the
caret's column falls outside `[offsetX, offsetX + width)`, the caret is out of
sight and should disappear — not cling to the left or right edge the way the stock
editor's clamping does.

The fix is to make the visibility flag cover both axes. The caret is visible only
when its position falls inside the visible window on both axes:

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

`showCursor` is a single boolean, so the two axes combine: the caret is shown only
when it is inside the window on both axes, and hidden the moment it leaves on
either. This keeps the flag's behavior consistent across axes — gone when you scroll
it out of sight, whether that is vertical or horizontal.

## Approach (decided)

Two decisions, both locked in:

1. **The decoupling lives entirely in `IndependentScrollEditor`.** That file exists
   for exactly this purpose, so the scrollbar path must not bypass it by calling
   `editorView.setViewport(...)` directly. Instead, the renderable exposes the
   decoupled scroll as its own method, and the panel's `onBarMouse` / `onArrow`
   route the pointer gesture through it. The renderable stays the single source of
   truth for the decoupling, the same way the wheel already works.

2. **The suppression is scoped to the scrollbar press only.** The native
   caret/viewport-edge re-anchor is neutralized only while a scrollbar press is in
   progress — the duration of the drag — not for the whole time the caret is near an
   edge. Once the press is released, the native behavior is left untouched.

### What this means concretely

- **`IndependentScrollEditor`** gains the scrollbar's scroll API. The panel stops
  calling `view.setViewport(...)` / `view.getTotalVirtualLineCount()` /
  `getLogicalLineInfo()` directly and instead asks the renderable to move the
  viewport by a fraction (thumb drag) or by one line (arrow nudge). The renderable
  applies the same offset math and clamping the wheel uses, passes
  `moveCursor = false` on every axis, and never fires a caret nudge.

- **The suppression is a press-scoped flag.** While a scrollbar press is in progress,
  the renderable holds the viewport to the pointer: the native auto-scroll that
  re-anchors the viewport when the caret's line nears an edge is suppressed for the
  duration of the press. When the press is released, the flag clears and the native
  behavior resumes. This is the same principle as the wheel's
  `_keepCursorOutside`-free path — nothing pulls the caret while the pointer is
  driving the scroll — just gated on the press rather than on the wheel event.

- **The caret-visibility flag stays in step.** The decoupling fix must not disturb
  the visibility geometry: the caret stays hidden while its line is scrolled out of
  the window, and reappears the moment it returns, independent of where the
  scrollbar pointer is. The flag must cover **both** axes — hiding the caret when
  its column scrolls out of the window is the new addition described in "The
  horizontal case" above. The suppression gates the *viewport* re-anchor, not the
  caret's own visibility.

## Files likely to change

- `src/components/ui-elements/IndependentScrollEditor.ts` — the decoupling
  policy; gains the scrollbar's scroll API and the press-scoped suppression.
- `src/components/ui-elements/CodeEditorPanel.tsx` — the scrollbar UI; its
  `onBarMouse` / `onArrow` / `scrollTo` / `nudge` handlers route the pointer gesture
  through the renderable instead of calling `setViewport` directly.
- `docs/code-editor-panel.md` — update to describe the final approach (kept in step
  with the code, per the repo's docs rule).