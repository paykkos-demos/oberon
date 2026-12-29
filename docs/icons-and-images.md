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

## Welcome video

`WelcomeView` plays `assets/welcome.mp4` in a loop with OpenTUI's `<video>`. It is
silent: `audio={false}` keeps OpenTUI from opening an audio device. If the video cannot
be played, its place stays empty and the screen still works.

To replace the video, run:

```bash
bun assets/prepare-video.ts <video>
```

The script writes `assets/welcome.mp4`. It raises the video's black to
`palette.background`, so its edges blend into the screen. Run it again with the original
video when that color changes. The current original is
`assets/oberon_uranus_crt_slow.mp4`.

OpenTUI's video code cannot read a file inside a standalone app. There, `fileOnDisk`
(`src/shared/file-on-disk.ts`) writes the video to a private temporary folder and deletes
it when Oberon exits.
