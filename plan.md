# Architecture investigation: Custom EditBufferRenderable without replacing the editor engine

Before considering a complete custom editor implementation, investigate whether
`CodeEditorView` can use OpenTUI's lower-level `EditBuffer` and `EditorView`
primitives directly.

## Objective

Achieve independent viewport scrolling while preserving OpenTUI's native editing
functionality.

## Investigate

- Can `CodeEditorView` use `EditBuffer` directly?
- Can it create and manage its own `EditorView`?
- Can it use `EditorView` for text layout, wrapping, selection and cursor
  calculations while independently controlling viewport positioning?
- Is the cursor visibility restriction located in `EditorView` itself or only in
  the higher-level `Textarea`/`EditBufferRenderable` integration?
- Can a custom `EditBufferRenderable` override the relevant behavior without
  replacing native editing functionality?

## Important constraints

Preserve:

- Native `EditBuffer`.
- Native cursor and selection state.
- Native Unicode and grapheme handling.
- Native text measurement and wrapping.
- Existing editing keyboard behavior.
- Mouse selection and clipboard integration.

Do not reimplement these features in JavaScript unless absolutely necessary.

Native undo/redo is not important. We want an undo history per tab down the
road anyway.
