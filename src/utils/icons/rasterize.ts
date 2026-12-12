/**
 * The SVG -> PNG rasterizer: reads a Seti icon's SVG out of the `seti-ui`
 * package and renders it to a PNG of the requested width via
 * `@resvg/resvg-js`.
 *
 * Rasterized PNGs are memoized per (icon, size) so a re-render reuses the same
 * bytes instead of re-running the rasterizer — which also lets OpenTUI's
 * `<image>` skip re-decoding, since `set source` compares by reference.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { Resvg } from "@resvg/resvg-js";

const require = createRequire(import.meta.url);

/** Absolute path to the `seti-ui` package's `icons/` directory. */
function setiIconsDir(): string {
  const pkgJson = require.resolve("seti-ui/package.json");
  return join(dirname(pkgJson), "icons");
}

// Memoized rasterized PNGs, keyed by "<icon>:<size>".
const pngCache = new Map<string, Uint8Array>();

/**
 * Rasterize a Seti icon's SVG to a PNG of the requested width (height follows the
 * SVG's aspect ratio, which for Seti is square). Returns the PNG bytes, or
 * `undefined` if the icon can't be read or rendered.
 */
export function iconPng(iconName: string, size: number): Uint8Array | undefined {
  const cacheKey = `${iconName}:${size}`;
  const cached = pngCache.get(cacheKey);
  if (cached) return cached;

  let svg: string;
  try {
    svg = readFileSync(join(setiIconsDir(), `${iconName}.svg`), "utf8");
  } catch {
    return undefined;
  }

  try {
    const png = new Resvg(svg, {
      fitTo: { mode: "width", value: size },
      background: "rgba(0,0,0,0)",
    }).render().asPng();
    const bytes = new Uint8Array(png);
    pngCache.set(cacheKey, bytes);
    return bytes;
  } catch {
    return undefined;
  }
}
