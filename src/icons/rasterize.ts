import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { Resvg } from "@resvg/resvg-js";
import { iconBackground } from "../shared/theme";
import { getRepaintToken } from "../shared/repaint-store";

const require = createRequire(import.meta.url);

function setiIconsDir(): string {
  const pkgJson = require.resolve("seti-ui/package.json");
  return join(dirname(pkgJson), "icons");
}

const pngCache = new Map<string, Uint8Array>();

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
