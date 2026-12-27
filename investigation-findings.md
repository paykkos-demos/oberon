# Investigation findings: Custom EditBufferRenderable without replacing the editor engine

## Executive summary

**Yes, a custom renderable can use `EditBuffer` + `EditorView` directly to achieve independent viewport scrolling.** The `EditorView` exposes `setViewport(x, y, w, h, moveCursor=false)`, which moves the viewport without moving the cursor. The "cursor visibility restriction" (the behavior that forces the cursor/viewport to stay in sync) is implemented in the **integration layer** (`EditBufferRenderable`), not in `EditorView` itself.

However, there are trade-offs: overriding the scroll behavior requires reimplementing some of the logic that `EditBufferRenderable` provides, and the native side may still enforce "cursor must be visible" when the cursor moves via keyboard (standard editor behavior).

---

## The OpenTUI editor stack

The editor is built in layers:

1. **`EditBuffer`** (lower-level primitive, exported from `@opentui/core`)
   - A text editing buffer with cursor management, incremental editing, and grapheme-aware operations.
   - Static factory: `EditBuffer.create(widthMethod, source, followSessionWidth?)`.
   - Owns the text, cursor, selection, marks, and undo points.
   - Exposes `setText`, `replaceText`, `getText`, `getCursorPosition`, `cellOffsetToStringIndex`, `getTextRange`, `setDefaultFg/Bg/Attributes`, `setSyntaxStyle`, etc.
   - This is the "native editing engine" — all text operations, Unicode/grapheme handling, and text measurement go through here.

2. **`EditorView`** (mid-level primitive, exported from `@opentui/core`)
   - Created via `EditorView.create(editBuffer, viewportWidth, viewportHeight)`.
   - A thin facade over native FFI (`contextEditorView*` calls).
   - Exposes: `setViewportSize`, `setViewport(x,y,w,h,moveCursor=true)`, `getViewport`, `setScrollMargin`, `setWrapMode`, `getVirtualLineCount`, `getTotalVirtualLineCount`, selection methods, cursor methods, text methods, `measureForDimensions`, `destroy`.
   - This is the "viewport" — it owns the viewport's position/size and the mapping between document coordinates and screen coordinates.

3. **`EditBufferRenderable`** (abstract integration layer, exported from `@opentui/core`)
   - A `Renderable` that owns an `EditBuffer` and an `EditorView`.
   - Created via a constructor that takes `(ctx, options)`.
   - Registers with the native scene via `setEditorView`.
   - Exposes the full editor API (text, cursor, selection, keyboard, mouse, scroll).
   - This is the "integration layer" — it decides the scroll policy (how the viewport moves in response to wheel/trackpad/selection).

4. **`TextareaRenderable`** (concrete renderable, exported from `@opentui/core`)
   - Extends `EditBufferRenderable`.
   - Adds keybindings, placeholder, focus/blur, submit.
   - This is what `<textarea>` maps to in the React reconciler.

5. **`InputRenderable`** (concrete renderable)
   - Extends `TextareaRenderable`.
   - Single-line variant.

---

## Answers to the 5 investigation questions

### Q1: Can `CodeEditorView` use `EditBuffer` directly?

**Yes.** `EditBuffer` is a standalone class exported from `@opentui/core` (via `export * from "./edit-buffer.js"` in `index.d.ts`). It has a static factory `EditBuffer.create(widthMethod, source, followSessionWidth?)`. A custom renderable can create its own `EditBuffer` instance and use it directly.

**Caveat:** `EditBuffer` requires a `NativeResourceOwner` (the `source` parameter). In the context of a renderable, this is the renderable's `_getOwner()` / resource context. So a custom renderable would create the `EditBuffer` with its own resource context.

### Q2: Can it create and manage its own `EditorView`?

**Yes.** `EditorView` is a standalone class exported from `@opentui/core` (via `export * from "./editor-view.js"` in `index.d.ts`). It has a static factory `EditorView.create(editBuffer, viewportWidth, viewportHeight)`. A custom renderable can create its own `EditorView` instance and manage it.

**Caveat:** `EditorView` requires the `EditBuffer` to have an owner (`editBuffer._getOwner()`). And the `EditorView` must be registered with the native scene via `setEditorView(renderable, view)`. So a custom renderable would need to:
1. Create the `EditBuffer` with its own resource context.
2. Create the `EditorView` from that `EditBuffer`.
3. Register the `EditorView` with the native scene via `setEditorView`.

### Q3: Can it use `EditorView` for text layout, wrapping, selection and cursor calculations while independently controlling viewport positioning?

**Yes.** `EditorView` exposes the full API for text layout, wrapping, selection, and cursor calculations:
- **Text layout:** `getVirtualLineCount`, `getTotalVirtualLineCount`, `measureForDimensions`.
- **Wrapping:** `setWrapMode`.
- **Selection:** `setSelection`, `updateSelection`, `setLocalSelection`, `updateLocalSelection`, `getSelection`, `hasSelection`, `getSelectedText`.
- **Cursor:** `getCursor`, `getVisualCursor`, `moveUpVisual`, `moveDownVisual`.
- **Viewport:** `setViewport(x, y, w, h, moveCursor)`, `getViewport`, `setViewportSize`, `setScrollMargin`.

And "independently controlling viewport positioning" is achievable via `setViewport(x, y, w, h, moveCursor=false)`. The `moveCursor` flag, when set to `false`, moves the viewport without moving the cursor. The JS integration layer itself uses `moveCursor=false` in the auto-scroll path (`onUpdate`), which confirms the native side supports "move the viewport without moving the cursor."

### Q4: Is the cursor visibility restriction in `EditorView` itself, or only in the higher-level `Textarea`/`EditBufferRenderable` integration?

**Only in the higher-level integration.** The "cursor visibility restriction" — the behavior that forces the cursor/viewport to stay in sync — is implemented in the **integration layer** (`EditBufferRenderable`), via:
1. `handleScroll` (wheel) always passing `moveCursor=true`.
2. The `_autoScrollVelocity` / `_autoScrollAccumulator` mechanism that advances the viewport during selection drag.
3. `onSelectionChanged` setting `_autoScrollVelocity` based on the selection's focus position.

`EditorView` itself is a thin facade over the native FFI. It exposes `setViewport(x, y, w, h, moveCursor=true)` with an explicit `moveCursor` flag. The native primitive `contextEditorViewSetViewport(context, view, viewport, sizeOnly?, moveCursor?)` accepts a `moveCursor` flag that can be set to `false`.

So the "cursor visibility restriction" is a **policy decision** made by the integration layer, not a hard constraint of the native primitive. A custom renderable can override this by calling `setViewport` with `moveCursor=false`.

**However**, there's a caveat: the native side may still enforce "cursor must be visible" when the cursor moves via keyboard. This is standard editor behavior: when you move the cursor with the keyboard, the viewport scrolls to keep the cursor visible. But this doesn't conflict with "independent viewport scrolling" — it's actually the desired behavior for a normal editor. The user's goal of "independent viewport scrolling" is about **mouse/trackpad scrolling** (scrolling the viewport without moving the cursor), not about keyboard cursor movement.

### Q5: Can a custom `EditBufferRenderable` override the relevant behavior without replacing native editing functionality?

**Yes.** A custom renderable can:
1. Extend `EditBufferRenderable` (or `Renderable` directly) and create its own `EditBuffer` + `EditorView`.
2. Override the scroll handlers (`handleScroll`, `onUpdate`) to use `moveCursor=false` and implement independent viewport scrolling.
3. Preserve the native editing functionality (text, cursor, selection, keyboard, mouse, clipboard) because all of these are provided by the native side via the `EditBuffer`/`EditorView` API.

**However**, there's a trade-off. `EditBufferRenderable` is an abstract class with a lot of built-in behavior (scroll handling, selection tracking, auto-scroll, etc.). Overriding this behavior requires reimplementing some of the logic that `EditBufferRenderable` provides. But the core editing functionality (text, cursor, selection, keyboard, mouse, clipboard) is preserved because it's provided by the native side.

---

## Recommendation

**The path forward is to create a custom `EditBufferRenderable` subclass (or a new `Renderable` that owns its own `EditBuffer` + `EditorView`) that:**

1. Creates its own `EditBuffer` and `EditorView` in the constructor.
2. Registers the `EditorView` with the native scene via `setEditorView`.
3. Overrides the scroll handlers to use `moveCursor=false` and implement independent viewport scrolling.
4. Exposes the full editor API (text, cursor, selection, keyboard, mouse, clipboard) by delegating to the `EditBuffer`/`EditorView`.

**However**, this is a significant amount of work. `EditBufferRenderable` is a complex class with a lot of built-in behavior. Reimplementing it correctly while preserving all the native editing functionality is a substantial effort.

**Alternative:** Instead of creating a custom renderable from scratch, consider **wrapping** the existing `TextareaRenderable` (or `EditBufferRenderable`) and adding a layer that intercepts scroll events and implements independent viewport scrolling. This would preserve all the existing behavior while adding the new capability.

---

## Key code locations

- **`EditBuffer`**: `node_modules/@opentui/core/edit-buffer.d.ts` (type definitions), implementation in `chunk-node-3ttxev57.js`.
- **`EditorView`**: `node_modules/@opentui/core/editor-view.d.ts` (type definitions), implementation in `chunk-node-3ttxev57.js`.
- **`EditBufferRenderable`**: `node_modules/@opentui/core/renderables/EditBufferRenderable.d.ts` (type definitions), implementation in `chunk-node-3ttxev57.js`.
- **`TextareaRenderable`**: `node_modules/@opentui/core/renderables/Textarea.d.ts` (type definitions), implementation in `chunk-node-3ttxev57.js`.
- **`NativeScene`**: `node_modules/@opentui/core/NativeScene.d.ts` (type definitions), implementation in `chunk-node-3ttxev57.js`.
