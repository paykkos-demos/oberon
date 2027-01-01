# Pictures

A tab of a picture shows the picture instead of text. SVG files are both: they open as a picture, and a button switches to their text.

| File in `src/pictures/` | Role |
|---|---|
| `picture-files.ts` | Which files are pictures, and the settings of a tab |
| `PictureView.tsx` | The picture, its buttons, scrollbars and wheel |
| `PictureBar.tsx` | The row above it |
| `PictureImage.tsx` | Draws the visible part |
| `picture-layout.ts` | Sizes in cells, zoom steps, and which pixels are visible |
| `use-picture.ts`, `load-picture.ts` | When to load, and turning each format into an image |
| `read-icon-file.ts` | The largest picture of an ICO or CUR file |
| `picture-image.ts` | Squares behind transparent pictures, sharp small ones, darkening |

`TabPicture.tsx` in `src/editor/` puts it into the panel. The text element stays mounted but hidden behind a picture, so that other tabs keep their carets and
scroll positions. It gets no keys then, and `focusedText` leaves it out, so nothing can be pasted into it.

## Formats

| Format | Read by |
|---|---|
| PNG, JPEG, WebP, GIF, BMP | `Bun.Image`, on every system |
| AVIF | `Bun.Image`, with the decoder of the system: macOS has one, Windows needs the AV1 Video Extension, and on Linux there is none |
| ICO, CUR | `readIconFile`. Newer ones hold a PNG, which goes on to `Bun.Image` |
| SVG | `@resvg/resvg-js`, like the [file icons](icons-and-images.md) |

- OpenTUI can read some of these itself, but only on the main thread. `Bun.Image` uses another one, and turns photos the right way up.
- The ending only decides that a file is a picture. What is in it decides how it is read.
- The result has sides of 3840 pixels at most, because OpenTUI takes 64 MB per picture. Larger ones are made smaller. The row above still tells the real size.
- An SVG is drawn with at least 2048 pixels, from the text of the tab, so unsaved changes are visible. Other files that it links to are not loaded.
- GIF and WebP animations show their first picture.
- A file is read again each time its tab is shown. A tab of pixels has no `disk` and no text, so it is never unsaved. `moveTabs` reads the file again if a
  rename turns a text into a picture, or the other way round.

## Size and scrolling

`picture` in `EditorTab` holds the zoom and the point in the middle of the panel, so the picture stays in place while it is zoomed or the panel
changes its size.

- Without a zoom, the picture fits into the panel. Small ones are enlarged to 256 pixels, so that icons can be recognized.
- The terminal places images in whole cells. `sizeInCells` rounds the side with fewer cells first and lets the other one follow, which keeps the shape.
- The shape needs the real size of a cell. `usePixelSize` in `src/app/` asks the terminal again when that can have changed, also without a change of the
  number of cells. The bundled terminal reports a guess (8 × 16) until its window is open.
- 100% means one pixel of the picture for each pixel that the terminal reports. On some high-resolution screens, that is not one real pixel.
- Scrolling only changes `crop`. OpenTUI then sends the terminal the new position, and not the picture again. Do not cut the source instead.
- A trackpad sends many wheel events before the next render. `scrollRef` in `PictureView` adds them up, because the layout is still the old one then.
- Pictures of up to 256 pixels are enlarged by repeating their pixels. The terminal would blur them.

[Dimming](architecture.md#dimming-behind-overlays) does not reach images, so `darkenedPart` makes a darker copy of the visible part. OpenTUI mixes colors by
their light, hence the `GAMMA`.

In terminals without images, the picture is drawn with block characters.
