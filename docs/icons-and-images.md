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

Many file icons are black or dark. A white line of one pixel around their shapes (`outline`) keeps
them visible on the dark surfaces, in the tree and in the editor's tabs. The folder icon has none.
The line is drawn behind the shape, so it takes nothing away from it.

To add a file type, add it to `extensionToIcon` or `filenameToIcon` in `mapper.ts`. The
value is the name of an SVG in `node_modules/seti-ui/icons`. A name that does not exist
gives no icon.

### Tab icons

`iconSourceForNavigation` draws the icons of the [navigation panel](navigation-panel.md). They
are single-colored: `rasterize.ts` replaces the colors of the SVG with the one it is given.

- They are drawn in the shape of the whole tab (`aspect`), with the icon in the middle.
- `navigation-icons.ts` picks an icon per tab, and a scale that makes them look equally large.
- `own-icons.ts` holds the icons that `seti-ui` does not have, as SVG text. They need no file in
  the standalone apps. `iconPng` looks there first.

`iconSourceForInfo` draws the large icon in the [info modal](file-tree.md#info), with the colors of the tree. The icon is as large as on a tab
(`TAB_HEIGHT`) in a [higher picture](file-tree.md#info), and the folder has the same scale as on its tab. The file icons fill about as much of their canvas as the other tab icons, so they need no scale.

### Icons on buttons

`ButtonIcon` draws the icons in rows and on buttons that are one row high: fetch, push and pull in the [branch picker](version-control.md#branch-picker), +, − and ↶ in the [list of changed files](version-control.md#adding-and-reverting), the × and ● of the tabs in the code editor, and the arrows of everything that
opens and closes, such as folders, groups, search results and blocks of code. A terminal draws every character in one size, and most of them leave much of the row empty. These icons in
`own-icons.ts` fill their canvas, and the picture has the exact shape of two cells.

- They fill three quarters of the row (`SCALE`), and all of it with `isHot`: under the pointer, or with the focus of the keyboard. They are orange then, like the arrows of the scrollbars. Labels take
  the same color from `iconColor` in `src/shared/icon-color.ts`.
- The arrows of what opens and closes are 20% smaller in both states (`ARROW_SCALE`).
- The background is that of the panel, from `SurfaceContext`. Where the row or button has another one, it has to be passed.
- The picture is decoded before it is shown. `<image>` decodes a PNG later, so the arrows beside the code would flicker while scrolling.
- Every arrow has an empty cell between it and what follows, because it fills both of its cells under the pointer.
- `IconButton` takes one as `picture`.
- In a terminal without pictures, the characters from `CHARACTERS` are shown instead, because an icon made of two blocks says nothing.
- `useOwnBrightness` keeps it bright in a modal, and dims it while another modal is above.

Icons are drawn darker while a menu or tooltip is open, see
[Dimming](architecture.md#dimming-behind-overlays). An icon inside an overlay passes `brightness: 1` to stay bright.

### Redrawing after a resize

An `<image>` only redraws when its `source` is a different object, and cached icons are
always the same object. The repaint counter is part of the cache key: bumping it after
a resize produces new PNG objects. Components that show icons call `useRepaintToken()`
so they render again.

## Welcome scene

The welcome screen draws its picture live, 30 times per second. There is no video file.

| File in `src/welcome/` | Job |
|---|---|
| `WelcomeScene.tsx` | Runs the animation and gives each frame to an `<image>` |
| `scene-size.ts` | Picks the size of the frames, and that of the scene in them |
| `layers.ts` | Loads the pictures of the stars, Uranus and Oberon at that size |
| `scene.ts` | Moves the pictures and draws them over each other |
| `crt-screen.ts` | Calculates the curved glass, color fringes and dark edges once per size |
| `crt.ts` | Adds scanlines, noise, afterglow, the switch-on effect and a short glitch |

- Closer pictures move further, which gives the scene depth. The movements have different
  lengths, so the scene does not visibly repeat.
- `Layer` pixels have their colors already multiplied by the alpha. Otherwise the edges
  of the planet and the moon get a dark or bright rim when they are scaled.
- A frame has a whole number of real pixels for each of its own, about 64,000 in total
  (`PIXELS`). More would make it slower: each frame goes to the terminal in full.
  Uneven scaling would make the scanlines look striped.
- Black becomes `palette.background`, so the edges blend into the screen.
- Frames go through OpenTUI's `NativeImagePool`, which reuses its memory. Without a free
  slot, the frame is skipped.
- The scene fills the whole window, also the margin around the app. It is made for 4:3 and never stretched: `coverSize` makes
  it just large enough, and what stands out is cut off evenly on both sides.
- OpenTUI cuts a hole into the image for the [panel](welcome-screen.md) in front of it. This needs a box with a solid background.
- A resize that changes the pixel size loads the pictures again, which takes about 13 ms. The animation continues
  where it was.

Speeds, sizes and positions are in `drawScene`, and the strength of the CRT effects is in
the constants of `crt.ts` and `crt-screen.ts`.

The pictures are rendered from the Blender scene. To render the stars and Uranus again, run
the command below. The moon is the picture from the [app icon](standalone-apps.md#the-icon).

```bash
blender -b --factory-startup blender/oberon_uranus_v3.blend -P assets/welcome/render-layers.py
```
