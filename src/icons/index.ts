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

/** The icon of the tree for the info modal. With a scale of 1, it fills as much of its picture as the icons of the navigation panel. */
export function iconSourceForInfo(
  filePath: string,
  isDirectory: boolean,
  height: number,
  options: IconOptions,
): Uint8Array | undefined {
  // The modal is an overlay, so its icon is not dimmed.
  const { scale = 1 } = options;
  const shared = { ...options, brightness: 1 };
  if (isDirectory) return iconPng("folder", height, { ...shared, scale: scale * navigationIcons.files.scale });
  return iconPng(iconNameForFile(filePath), height, { ...shared, outline: palette.iconOutline });
}

export function iconSourceForNavigation(
  tab: NavigationTabId,
  height: number,
  options: IconOptions,
): Uint8Array | undefined {
  const { name, scale } = navigationIcons[tab];
  return iconPng(name, height, { ...options, scale });
}
