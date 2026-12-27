# Custom icons — the Seti icon pipeline

Oberon draws **file-type icons as inline images**, because a terminal has no
built-in notion of a file-type icon. The icons are the **Seti** set — the same
SVGs VSCode's Seti/file-icons theme uses — shipped by the `seti-ui` package, and
rastered to PNG on the fly so OpenTUI's `<image>` renderable can paint them with
the terminal's image protocol (Kitty / Sixel).

The whole pipeline lives under `src/utils/icons/` and is split into three modules
with one clear job each, plus the two panels that consume the result.

## The flow for a single icon

1. **resolve** which Seti icon a given file maps to (by name, then by extension)
   — `mapper.ts`
2. **read** that icon's SVG out of the `seti-ui` package
3. **rasterize** the SVG to a PNG via `@resvg/resvg-js` — `rasterize.ts`
4. **hand the PNG bytes** to OpenTUI, which decodes and paints them through the
   terminal's image protocol.

## `mapper.ts` — filename → icon name

Resolves which Seti icon a given file or directory path maps to. Resolution is
**name-first, then extension**: a well-known filename (e.g. `package.json` →
`npm`) wins over its extension, so files like lockfiles and config files get the
icon their ecosystem associates with them.

- `extensionToIcon` — an extension → icon table that mirrors the mapping the
  Seti/Atom file-icons theme uses, so the icon shown for a file matches what
  VSCode's Seti theme shows.
- `filenameToIcon` — a filename → icon table for well-known files that have no
  useful extension (or where the name is a stronger signal than the extension).
  Checked **before** the extension map.
- `defaultIcon` (`"default"`) — the fallback for files whose type isn't recognized.

Directories always resolve to the single `"folder"` glyph: Seti ships one folder
icon (there is no open/closed variant).

## `rasterize.ts` — SVG → PNG

`iconPng(iconName, size, background, glyphScale)` reads the icon's SVG out of the
`seti-ui` package and renders it to a PNG of the requested width (height follows
the SVG's aspect ratio, which for Seti is square) on the given background,
returning the PNG bytes (a `Uint8Array`), or `undefined` if the icon can't be
read or rendered.

Two details make the output look right in a terminal:

- **The background** defaults to the panel background (`iconBackground` in
  `src/theme.ts`, i.e. `palette.panel`), so the glyph blends into the panel it sits
  on rather than sitting on an opaque or transparent box.
- **`glyphScale`** shrinks the glyph inside that fixed-size canvas. Seti's folder
  glyph spans nearly its whole canvas while file glyphs sit inset within theirs, so
  at the same pixel size the folder icon reads visually larger. Drawing the folder
  glyph at 90% (`DIRECTORY_GLYPH_SCALE` in `index.ts`) — padding its canvas so the
  glyph shrinks 10% inside the fixed-size slot — keeps folder and file icons
  visually balanced without changing the row geometry. This is done by widening the
  SVG's `viewBox` (`expandViewBox`), since Seti SVGs ship without width/height
  attributes and the rasterizer fixes the output size with `fitTo`.

### Memoization & the repaint token

Rasterized PNGs are **memoized** per
`"<icon>:<size>:<background>:<scale>#<repaint token>"`, so a re-render reuses the
same bytes instead of re-running the rasterizer.

The **repaint token** (a counter in the `repaint` Zustand store, exposed through
`src/utils/repaint.ts`) is folded into that cache key. This exists because of a
subtle rendering problem:

- OpenTUI's native resize path re-lays-out and repaints, but it **never
  reconfigures the image renderables** — the `source` setter early-returns when the
  incoming value is `===` the one already stored.
- A plain React re-render can't fix this on its own either: the reconciler only
  calls the `source` setter when the incoming prop is a *different reference*, and
  the icon PNGs are memoized by reference, so a re-render would hand `<image>` the
  same bytes and the setter would skip reconfigure.

So a debounced resize **bumps the token**, the token changes the cache key, the
memo misses, and a **fresh `Uint8Array`** is produced. The new reference reaches
`<image>`, the reconciler's reference-equality check sees the change, and the
`source` setter reconfigures (re-decodes / re-uploads) the image. Nothing
unmounts, so every piece of panel state — a scrolled editor, an open folder, which
panel has focus — survives.

## `index.ts` — the public surface

`index.ts` is the single public surface the views import from. It re-exports the
mapper and rasterizer and adds two convenience wrappers:

- `iconSourceForFile(filePath, size, background)` — the icon for a file as PNG
  bytes, ready to pass to `<image source={...} />`. Returns `undefined` only if
  the icon set is missing or the SVG fails to render.
- `iconSourceForDirectory(size, background)` — the icon for a directory, drawing
  the `"folder"` glyph at `DIRECTORY_GLYPH_SCALE` (0.9) so it reads visually
  balanced against file icons.

## Consumers

- `src/components/ui-elements/FileTreePanel.tsx` — each tree row pairs the
  entry's icon beside its name. The icon is composited onto the row's own surface
  (the selection's channel) so the glyph blends in whether the row is selected or
  not — otherwise a selected row's icons would sit on a square of the unselected
  (darker) panel color.
- `src/components/ui-elements/TabBar.tsx` — each tab shows the file's icon beside
  its name, composited onto the chip's own surface. The chip has three surfaces
  (active, hovered, idle) and the icon tracks whichever is current, so an active
  or hovered tab's icon never sits on a square of a different tone.

Both consumers subscribe to the **repaint token** (`useRepaintToken`) so their rows
re-render after a settled resize, which (via the cache-key mechanism above) forces
the icons to repaint.