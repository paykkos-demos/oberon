import { useContext } from "react";
import { NativeImage, resolveImageRenderProtocol, type CliRenderer } from "@opentui/core";
import { useRenderer } from "@opentui/react";
import { cellSize } from "../shared/cell-size";
import { useOwnBrightness } from "../shared/overlay-store";
import { useRepaintToken } from "../shared/repaint-store";
import { SurfaceContext } from "../shared/surface-context";
import { iconColor } from "../shared/icon-color";
import { iconPng } from "./rasterize";

/** The icons, each with the two characters that stand for it in a terminal without pictures. */
const CHARACTERS = {
  fetch: " ↻",
  push: " ↑",
  pull: " ↓",
  add: " +",
  unstage: " −",
  revert: " ↶",
  close: " ×",
  unsaved: " ●",
  closed: " ▸",
  open: " ▾",
  allClosed: "▸▸",
  allOpen: "▾▾",
} as const;

export type ButtonIconName = keyof typeof CHARACTERS;

export const BUTTON_ICON_WIDTH = 2;

/** How much of the row an icon fills. The rest is there to grow into. */
const SCALE = 0.75;

/** The arrows of what opens and closes are smaller, at rest and under the pointer. There are many of them, and they are filled shapes. */
const ARROW_SCALE = 0.8;
const ARROWS: ReadonlySet<ButtonIconName> = new Set(["closed", "open", "allClosed", "allOpen"]);

const images = new WeakMap<Uint8Array, NativeImage>();

/** Without them, an icon would only be a few blocks. */
export const canShowPictures = (renderer: CliRenderer) =>
  resolveImageRenderProtocol("auto", renderer.capabilities, renderer.resolution !== null) !== "blocks";

/** Ready at once. Otherwise, an icon that appears while scrolling would be empty for a moment. */
export function decoded(png: Uint8Array): NativeImage {
  const image = images.get(png) ?? NativeImage.decode(png);
  images.set(png, image);
  return image;
}

interface ButtonIconProps {
  name: ButtonIconName;
  /** At rest. */
  color: string;
  /** The color behind it, if it is not that of the panel. */
  background?: string;
  /** Under the pointer, or with the focus of the keyboard. It is larger then, and has the color of `iconColor`, as its label should. */
  isHot: boolean;
}

/** An icon for something that is one row high. It uses the whole row, which no character does. */
export function ButtonIcon({ name, color: ownColor, background, isHot }: ButtonIconProps) {
  const renderer = useRenderer();
  const surface = useContext(SurfaceContext);
  const brightness = useOwnBrightness();
  useRepaintToken();
  const color = iconColor(isHot, ownColor);
  if (!canShowPictures(renderer)) {
    return (
      <text fg={color} width={BUTTON_ICON_WIDTH} flexShrink={0} wrapMode="none" selectable={false}>
        {CHARACTERS[name]}
      </text>
    );
  }
  const cell = cellSize(renderer);
  const png = iconPng(name, Math.round(cell.height), {
    background: background ?? surface,
    color,
    scale: (isHot ? 1 : SCALE) * (ARROWS.has(name) ? ARROW_SCALE : 1),
    aspect: (BUTTON_ICON_WIDTH * cell.width) / cell.height,
    brightness,
  });
  return <image source={png && decoded(png)} protocol="auto" fit="fill" width={BUTTON_ICON_WIDTH} height={1} flexShrink={0} />;
}
