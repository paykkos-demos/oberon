import type { NavigationTabId } from "../navigation/navigation-tabs";
import { palette } from "../shared/theme";
import { iconNameForFile } from "./mapper";
import { navigationIcons } from "./navigation-icons";
import { iconPng, type IconOptions } from "./rasterize";

export { iconNameForFile } from "./mapper";
export { iconPng } from "./rasterize";

export function iconSourceForFile(
  filePath: string,
  size = 32,
  background?: string,
): Uint8Array | undefined {
  return iconPng(iconNameForFile(filePath), size, { background, outline: palette.iconOutline });
}

const DIRECTORY_GLYPH_SCALE = 0.9;

export function iconSourceForDirectory(
  size = 32,
  background?: string,
): Uint8Array | undefined {
  return iconPng("folder", size, { background, scale: DIRECTORY_GLYPH_SCALE });
}

export function iconSourceForNavigation(
  tab: NavigationTabId,
  height: number,
  options: IconOptions,
): Uint8Array | undefined {
  const { name, scale } = navigationIcons[tab];
  return iconPng(name, height, { ...options, scale });
}
