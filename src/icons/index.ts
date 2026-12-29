import { iconNameForFile } from "./mapper";
import { iconPng } from "./rasterize";

export { iconNameForFile } from "./mapper";
export { iconPng } from "./rasterize";

export function iconSourceForFile(
  filePath: string,
  size = 32,
  background?: string,
): Uint8Array | undefined {
  return iconPng(iconNameForFile(filePath), size, background);
}

const DIRECTORY_GLYPH_SCALE = 0.9;

export function iconSourceForDirectory(
  size = 32,
  background?: string,
): Uint8Array | undefined {
  return iconPng("folder", size, background, DIRECTORY_GLYPH_SCALE);
}
