# Icons and images

Images are drawn with OpenTUI's `<image>` and `protocol="auto"`: the renderer uses the
best image protocol the terminal has, or block characters.

## File icons

The icons are the SVG files of the `seti-ui` package. `src/icons/` turns a path
into a PNG:

1. `mapper.ts` picks the icon: by exact file name, then by extension, then `default`.
2. `rasterize.ts` renders the SVG with `@resvg/resvg-js` and caches the PNG.
3. `index.ts` offers `iconSourceForFile` and `iconSourceForDirectory`.

An icon has no transparency. Pass the color of the surface it is on as `background`, or
it shows as a square of another color. The folder icon is drawn at 90%, because it fills
more of its canvas than the file icons do.

To add a file type, add it to `extensionToIcon` or `filenameToIcon` in `mapper.ts`. The
value is the name of an SVG in `node_modules/seti-ui/icons`. A name that does not exist
gives no icon.

### Redrawing after a resize

An `<image>` only redraws when its `source` is a different object, and cached icons are
always the same object. The repaint counter is part of the cache key: bumping it after
a resize produces new PNG objects. Components that show icons call `useRepaintToken()`
so they render again.

## Welcome animation

`src/welcome/FramePlayer.tsx` plays the PNG files in `assets/frames` at 30 frames per second. It reads
all of them into memory when it mounts.

- `loadFrames` and `renderFrame` in `frame-image.ts` read the files and scale a frame.
- Each frame is one `<image>` per row. `startRowSweep` in `row-sweep.ts` times them: the rows are updated one after another across the
  frame's time instead of all at once.
- `matchBlackPoint` shifts the frame's black to the app's background color.
- Nothing is drawn if the terminal does not report its size in pixels.

To replace the animation, empty `assets/frames` and run:

```bash
bun assets/extract-frames.ts <video> assets/frames
```

The script also removes color metadata that OpenTUI's decoder rejects.
