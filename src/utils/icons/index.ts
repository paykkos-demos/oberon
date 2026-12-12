/**
 * File-icon API: turn the Seti icon set (the SVGs shipped by the `seti-ui`
 * package — the same icon set VSCode's Seti theme uses) into raster images that
 * OpenTUI's `<image>` renderable can paint with the sixel protocol.
 *
 * The flow for a single icon is:
 *   1. resolve which Seti icon a given file maps to (by extension, then by name),
 *   2. read that icon's SVG from the package,
 *   3. rasterize the SVG to a PNG via `@resvg/resvg-js`,
 *   4. hand the PNG bytes to OpenTUI, which decodes and paints them.
 *
 * Steps 1 (mapper.ts) and 2-3 (rasterize.ts) are separate modules; this file is
 * the single public surface the views import from.
 */
import { iconNameForFile } from "./mapper";
import { iconPng } from "./rasterize";

export { iconNameForFile } from "./mapper";
export { iconPng } from "./rasterize";

/**
 * The icon for a file as PNG bytes, ready to pass to `<image source={...} />`.
 * Returns `undefined` only if the icon set is missing or the SVG fails to render.
 *
 * The glyph is composited onto the given background, which defaults to the panel
 * background so the icon blends into the panel it sits on.
 */
export function iconSourceForFile(
  filePath: string,
  size = 32,
  background?: string,
): Uint8Array | undefined {
  return iconPng(iconNameForFile(filePath), size, background);
}

/**
 * The icon for a directory as PNG bytes. Seti ships a single "folder" icon (there
 * is no open/closed variant), so every directory resolves to the same glyph.
 */
export function iconSourceForDirectory(
  size = 32,
  background?: string,
): Uint8Array | undefined {
  return iconPng("folder", size, background);
}
