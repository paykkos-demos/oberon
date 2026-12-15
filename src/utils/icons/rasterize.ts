/**
 * The SVG -> PNG rasterizer: reads a Seti icon's SVG out of the `seti-ui`
 * package and renders it to a PNG of the requested width via
 * `@resvg/resvg-js`.
 *
 * Rasterized PNGs are memoized per (icon, size, background, scale, repaint
 * token) so a re-render reuses the same bytes instead of re-running the
 * rasterizer. The repaint token is folded into the key: when it bumps (on a
 * debounced resize) the key changes, the memo misses, and a fresh
 * `Uint8Array` is produced — a new reference that forces OpenTUI's `source`
 * setter to reconfigure the image and repaint it.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { Resvg } from "@resvg/resvg-js";
import { iconBackground } from "../../theme";
import { getRepaintToken } from "../repaint";

const require = createRequire(import.meta.url);

/** Absolute path to the `seti-ui` package's `icons/` directory. */
function setiIconsDir(): string {
  const pkgJson = require.resolve("seti-ui/package.json");
  return join(dirname(pkgJson), "icons");
}

// Memoized rasterized PNGs, keyed by "<icon>:<size>:<background>:<scale>".
const pngCache = new Map<string, Uint8Array>();

/**
 * Expand an SVG's viewBox so its content occupies `fill` of the rendered canvas,
 * centered, the extra space becoming padding. Seti SVGs ship without width/height
 * attributes and the rasterizer fixes the output size with `fitTo`, so widening
 * the viewBox is the only way to render the glyph smaller inside the same pixel
 * box: the canvas grows to native/`fill` on each side and the glyph keeps its
 * native size, occupying `fill` of it instead of all of it.
 */
function expandViewBox(svg: string, fill: number): string {
  const match = /viewBox="([^"]*)"/.exec(svg);
  if (!match || !(fill > 0)) return svg;
  const parts = match[1].trim().split(/[\s,]+/).map(Number);
  if (parts.length !== 4 || !parts.every(Number.isFinite)) return svg;
  const [minX, minY, width, height] = parts;
  if (width <= 0 || height <= 0) return svg;
  const padX = (width * (1 / fill - 1)) / 2;
  const padY = (height * (1 / fill - 1)) / 2;
  const expanded = [
    minX - padX,
    minY - padY,
    width + 2 * padX,
    height + 2 * padY,
  ]
    .map((n) => n.toFixed(4))
    .join(" ");
  return svg.replace(/viewBox="[^"]*"/, `viewBox="${expanded}"`);
}

/**
 * Rasterize a Seti icon's SVG to a PNG of the requested width (height follows the
 * SVG's aspect ratio, which for Seti is square) on the given background color,
 * returning the PNG bytes, or `undefined` if the icon can't be read or rendered.
 *
 * The background defaults to the panel background, so the glyph blends into the
 * panel it sits on rather than sitting on an opaque or transparent box.
 *
 * `glyphScale` shrinks the glyph inside that fixed-size canvas: at 0.9 the glyph
 * spans 90% of the output and the remaining 10% is padding, so the icon renders
 * visually smaller without changing the size of the slot it sits in.
 */
export function iconPng(
  iconName: string,
  size: number,
  background: string = iconBackground,
  glyphScale = 1,
): Uint8Array | undefined {
  const cacheKey = `${iconName}:${size}:${background}:${glyphScale}#${getRepaintToken()}`;
  const cached = pngCache.get(cacheKey);
  if (cached) return cached;

  let svg: string;
  try {
    svg = readFileSync(join(setiIconsDir(), `${iconName}.svg`), "utf8");
  } catch {
    return undefined;
  }

  try {
    const png = new Resvg(expandViewBox(svg, glyphScale), {
      fitTo: { mode: "width", value: size },
      background,
    }).render().asPng();
    const bytes = new Uint8Array(png);
    pngCache.set(cacheKey, bytes);
    return bytes;
  } catch {
    return undefined;
  }
}
