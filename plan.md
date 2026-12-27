# Implementation plan: Custom editor renderable with independent viewport scrolling

## Objective

Achieve independent viewport scrolling while preserving OpenTUI's native editing
functionality.

## Recommended approach

Create a custom renderable that owns its own `EditBuffer` + `EditorView` and
overrides the scroll behavior to use `moveCursor=false`, enabling the viewport to
move independently of the cursor.

### Why this works

The investigation (see `investigation-findings.md`) established:

1. **`EditBuffer` and `EditorView` are standalone, exported classes.** Both can be
   created directly via their static factories (`EditBuffer.create(...)`,
   `EditorView.create(editBuffer, w, h)`).

2. **`EditorView` exposes an explicit `moveCursor` flag.** The native primitive
   `contextEditorViewSetViewport(context, view, viewport, sizeOnly?, moveCursor?)`
   accepts a `moveCursor` flag that can be set to `false`, allowing the viewport to
   move without moving the cursor.

3. **The "cursor visibility restriction" is a policy decision, not a hard
   constraint.** The behavior that forces the cursor/viewport to stay in sync is
   implemented in the integration layer (`EditBufferRenderable`), via:
   - `handleScroll` (wheel) always passing `moveCursor=true`.
   - The `_autoScrollVelocity` / `_autoScrollAccumulator` mechanism that advances
     the viewport during selection drag.

   A custom renderable can override this by calling `setViewport` with
   `moveCursor=false`.

### Key implementation steps

1. **Create a custom renderable** (e.g., `CodeEditorRenderable`) that extends
   `Renderable` (or `EditBufferRenderable` if we want to reuse some behavior).

2. **Own an `EditBuffer` and `EditorView`:**
   - Create the `EditBuffer` with the renderable's resource context.
   - Create the `EditorView` from that `EditBuffer`.
   - Register the `EditorView` with the native scene via `setEditorView`.

3. **Override the scroll handlers** to use `moveCursor=false` and implement
   independent viewport scrolling:
   - Wheel/trackpad scrolling moves the viewport without moving the cursor.
   - Selection drag can still auto-scroll (if desired), but the cursor stays at its
     document position.

4. **Expose the full editor API** (text, cursor, selection, keyboard, mouse,
   clipboard) by delegating to the `EditBuffer`/`EditorView`.

### Important constraints

Preserve:

- Native `EditBuffer`.
- Native cursor and selection state.
- Native Unicode and grapheme handling.
- Native text measurement and wrapping.
- Existing editing keyboard behavior.
- Mouse selection and clipboard integration.

Do not reimplement these features in JavaScript unless absolutely necessary.

Native undo/redo is not important. We want an undo history per tab down the road
anyway.

## Trade-offs

This is a significant amount of work. `EditBufferRenderable` is a complex class
with a lot of built-in behavior (scroll handling, selection tracking, auto-scroll,
etc.). Overriding this behavior requires reimplementing some of the logic that
`EditBufferRenderable` provides.

However, the core editing functionality (text, cursor, selection, keyboard, mouse,
clipboard) is preserved because it's provided by the native side via the
`EditBuffer`/`EditorView` API.

## Alternative

Instead of creating a custom renderable from scratch, consider **wrapping** the
existing `TextareaRenderable` (or `EditBufferRenderable`) and adding a layer that
intercepts scroll events and implements independent viewport scrolling. This would
preserve all the existing behavior while adding the new capability.

However, this may not work because `TextareaRenderable` doesn't expose the
internal scroll handlers.

## References

- Investigation findings: `investigation-findings.md`
- OpenTUI core source: `node_modules/@opentui/core/`
  - `edit-buffer.d.ts`, `editor-view.d.ts` (type definitions)
  - `renderables/EditBufferRenderable.d.ts`, `renderables/Textarea.d.ts`
  - `NativeScene.d.ts` (native scene surface)
  - Implementation in `chunk-node-3ttxev57.js`
