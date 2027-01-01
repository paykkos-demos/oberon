const PIXEL_FILE = /\.(png|apng|jpe?g|jfif|gif|webp|avif|bmp|ico|cur)$/i;

/** Pictures made of pixels. They have no text that could be edited. */
export const isPixelFile = (file: string) => PIXEL_FILE.test(file);

/** Pictures that are text at the same time. */
export const isSvgFile = (file: string) => /\.svg$/i.test(file);

/** How a tab shows its picture. */
export interface PictureSettings {
  /** The size on screen divided by the real one, or null to fit the picture into the panel. */
  zoom: number | null;
  /** The point of the picture in the middle of the panel, each from 0 to 1. */
  centerX: number;
  centerY: number;
  /** Only for SVG files. */
  showsText: boolean;
}

export const DEFAULT_PICTURE: PictureSettings = { zoom: null, centerX: 0.5, centerY: 0.5, showsText: false };

/** Whether a tab shows a picture instead of text. */
export function showsPicture(tab: { path: string; picture?: PictureSettings; changes?: object }): boolean {
  return !tab.changes && (isPixelFile(tab.path) || (isSvgFile(tab.path) && !tab.picture?.showsText));
}
