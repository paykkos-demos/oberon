import fs from "node:fs";
import { NativeImage } from "@opentui/core";
import { Resvg, renderAsync } from "@resvg/resvg-js";
import { screenImage } from "./picture-image";
import { readIconFile } from "./read-icon-file";

export interface Picture {
  /** Ready for the screen. It can have another size than the picture itself. Whoever loads it frees it. */
  image: NativeImage;
  width: number;
  height: number;
  format: string;
  /** In bytes. */
  fileSize: number;
}

/** OpenTUI takes up to 64 MB for a picture. One with sides of this length always fits. */
const MAX_SIDE = 3840;
const MAX_PIXELS = 120_000_000;
/** SVG files have no pixels. This many keep them sharp when they are enlarged. */
const SVG_SIDE = 2048;

const NO_PICTURE = "This file is not a picture that Oberon can read.";
const MESSAGES: Partial<Record<string, string>> = {
  ENOENT: "This file no longer exists.",
  EACCES: "Oberon has no permission to read this file.",
  EPERM: "Oberon has no permission to read this file.",
  ERR_IMAGE_TOO_MANY_PIXELS: "This picture is too large to show.",
  ERR_OUT_OF_MEMORY: "This picture is too large to show.",
  ERR_IMAGE_FORMAT_UNSUPPORTED:
    process.platform === "win32"
      ? "Windows cannot read this format yet. Install the AV1 Video Extension from the Microsoft Store."
      : "Your system cannot read pictures of this format.",
};

/** What to tell the user if `loadPicture` fails. */
export function pictureProblem(error: unknown): string {
  return MESSAGES[(error as { code?: string }).code ?? ""] ?? NO_PICTURE;
}

async function loadSvg(text: string): Promise<Omit<Picture, "fileSize">> {
  const { width, height } = new Resvg(text, { font: { loadSystemFonts: false } });
  const longest = Math.max(width, height);
  const zoom = Math.min(Math.max(longest, SVG_SIDE), MAX_SIDE) / longest;
  const drawn = await renderAsync(text, {
    fitTo: { mode: "zoom", value: zoom },
    // Loading them takes a moment.
    font: { loadSystemFonts: text.includes("<text") },
  });
  const image = screenImage(NativeImage.decode(new Uint8Array(drawn.asPng())));
  return { image, width: Math.round(width), height: Math.round(height), format: "SVG" };
}

/** Bun reads the file outside of the main thread, and turns photos the right way up. */
async function loadPixels(bytes: Uint8Array): Promise<Omit<Picture, "fileSize">> {
  const source = new Bun.Image(bytes, { maxPixels: MAX_PIXELS });
  const { width, height, format } = await source.metadata();
  const png = await source
    .resize(MAX_SIDE, MAX_SIDE, { fit: "inside", withoutEnlargement: true })
    .png({ compressionLevel: 1 })
    .bytes();
  const decoded = NativeImage.decode(png);
  const isTurned = width > height !== decoded.width > decoded.height && width !== height;
  const size = isTurned ? { width: height, height: width } : { width, height };
  return { image: screenImage(decoded), ...size, format: format.toUpperCase() };
}

async function loadFile(bytes: Uint8Array): Promise<Omit<Picture, "fileSize">> {
  const icon = readIconFile(bytes);
  if (!icon) return loadPixels(bytes);
  if ("png" in icon) return { ...(await loadPixels(icon.png)), format: "ICO" };
  const { pixels, width, height } = icon;
  return { image: screenImage(NativeImage.fromRgba(pixels, width, height)), width, height, format: "ICO" };
}

/** Loads a picture from its file, or an SVG from its text. */
export async function loadPicture(file: string, svg: string | null): Promise<Picture> {
  if (svg !== null) return { ...(await loadSvg(svg)), fileSize: Buffer.byteLength(svg) };
  const bytes = await fs.promises.readFile(file);
  return { ...(await loadFile(bytes)), fileSize: bytes.length };
}
