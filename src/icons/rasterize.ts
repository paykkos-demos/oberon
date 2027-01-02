import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Resvg } from "@resvg/resvg-js";
import { iconsFolder } from "../shared/asset-paths";
import { iconBackground } from "../shared/theme";
import { getBrightness } from "../shared/overlay-store";
import { getRepaintToken } from "../shared/repaint-store";
import { ownIcons } from "./own-icons";

const pngCache = new Map<string, Uint8Array>();

export interface IconOptions {
  background?: string;
  /** How much of the canvas the glyph fills. */
  scale?: number;
  /** One color for the whole icon, instead of its own ones. */
  color?: string;
  /** The color of a line of one pixel around the glyph. */
  outline?: string;
  /** Width divided by height. The glyph stays in the middle. Without it, the canvas keeps the shape it has in the SVG. */
  aspect?: number;
  /** Where the middle of the glyph is, from 0 at the top to 1 at the bottom. */
  centerY?: number;
  /** 1 for an icon on an overlay, which is not dimmed. Without it, the icon follows the app. */
  brightness?: number;
}

function expandViewBox(svg: string, fill: number, aspect: number | undefined, centerY: number): string {
  const match = /viewBox="([^"]*)"/.exec(svg);
  if (!match || !(fill > 0)) return svg;
  const parts = match[1].trim().split(/[\s,]+/).map(Number);
  if (parts.length !== 4 || !parts.every(Number.isFinite)) return svg;
  const [minX, minY, width, height] = parts;
  if (width <= 0 || height <= 0) return svg;
  // Some canvases are wider than high, with a lot of space at the sides. The glyph must not be stretched.
  const padX = ((height * (aspect ?? width / height)) / fill - width) / 2;
  const canvasHeight = height / fill;
  const expanded = [
    minX - padX,
    minY + height / 2 - centerY * canvasHeight,
    width + 2 * padX,
    canvasHeight,
  ]
    .map((n) => n.toFixed(4))
    .join(" ");
  return svg.replace(/viewBox="[^"]*"/, `viewBox="${expanded}"`);
}

/** Draws the whole icon in one color. */
function tinted(svg: string, color: string): string {
  return svg.replace(/ fill="[^"]*"/g, "").replace("<svg ", `<svg fill="${color}" `);
}

/** Draws a line of one pixel around every shape, behind its own color. */
function outlined(svg: string, color: string, height: number): string {
  const canvasHeight = Number(/viewBox="[^"]*?([\d.]+)"/.exec(svg)?.[1]);
  // Half of a line lies inside the shape, where the shape covers it.
  const width = (2 * canvasHeight) / height;
  const line = `stroke="${color}" stroke-width="${width}" stroke-linejoin="round" paint-order="stroke"`;
  return svg.replace("<svg ", `<svg ${line} `);
}

/** Covers the whole canvas, with its background, with a translucent black. */
function darkened(svg: string, brightness: number): string {
  const viewBox = /viewBox="([^"]*)"/.exec(svg)?.[1].trim().split(/[\s,]+/);
  if (brightness === 1 || !viewBox) return svg;
  const [x, y, width, height] = viewBox;
  const cover = `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="#000" fill-opacity="${1 - brightness}" stroke="none"/>`;
  return svg.replace(/<\/svg>\s*$/, `${cover}</svg>`);
}

export function iconPng(
  iconName: string,
  height: number,
  { background = iconBackground, scale = 1, color, outline, aspect, centerY = 0.5, brightness = getBrightness() }: IconOptions = {},
): Uint8Array | undefined {
  const cacheKey = `${iconName}:${height}:${background}:${scale}:${color ?? ""}:${outline ?? ""}:${aspect ?? ""}:${centerY}:${brightness}#${getRepaintToken()}`;
  const cached = pngCache.get(cacheKey);
  if (cached) return cached;

  let svg: string;
  try {
    svg = ownIcons[iconName] ?? readFileSync(join(iconsFolder, `${iconName}.svg`), "utf8");
    if (color !== undefined) svg = tinted(svg, color);
  } catch {
    return undefined;
  }

  try {
    const canvas = expandViewBox(svg, scale, aspect, centerY);
    const icon = outline === undefined ? canvas : outlined(canvas, outline, height);
    const png = new Resvg(darkened(icon, brightness), {
      fitTo: { mode: "width", value: Math.round(height * (aspect ?? 1)) },
      background,
      // Loading them takes about 40 ms per icon, and no icon has text.
      font: { loadSystemFonts: false },
    }).render().asPng();
    const bytes = new Uint8Array(png);
    pngCache.set(cacheKey, bytes);
    return bytes;
  } catch {
    return undefined;
  }
}
