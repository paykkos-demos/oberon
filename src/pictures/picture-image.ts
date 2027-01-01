import { NativeImage, parseColor } from "@opentui/core";
import { palette } from "../shared/theme";

const SHARP_BELOW = 256;
const SHARP_SIZE = 1024;
const CHECKER_SQUARES = 32;
/** OpenTUI mixes colors by their light, but the rest of the app is dimmed by the plain color values. */
const GAMMA = 2.2;

const longest = ({ width, height }: NativeImage) => Math.max(width, height);

/** Runs a step that makes a new image, and frees the old one. */
export function replaceImage(image: NativeImage, step: (image: NativeImage) => NativeImage): NativeImage {
  try {
    return step(image);
  } finally {
    image.dispose();
  }
}

/** Repeats the pixels of a small picture. The terminal would blur them when it enlarges the picture. */
function sharpened(image: NativeImage): NativeImage {
  const factor = longest(image) > SHARP_BELOW ? 1 : Math.floor(SHARP_SIZE / longest(image));
  return image.resize({ width: image.width * factor, height: image.height * factor, kernel: "nearest" });
}

/** Puts squares of two colors behind a picture, as other programs do for transparent ones. */
function onChecker(image: NativeImage): NativeImage {
  const square = Math.max(1, Math.round(longest(image) / CHECKER_SQUARES));
  const columns = Math.ceil(image.width / square);
  const rows = Math.ceil(image.height / square);
  const colors = [palette.checkerLight, palette.checkerDark].map((color) => parseColor(color).toInts());
  const pixels = new Uint8Array(columns * rows * 4);
  for (let i = 0; i < columns * rows; i++) pixels.set(colors[((i % columns) + Math.floor(i / columns)) % 2], i * 4);

  const squares = replaceImage(NativeImage.fromRgba(pixels, columns, rows), (small) =>
    small.resize({ width: columns * square, height: rows * square, kernel: "nearest" }),
  );
  const background = replaceImage(squares, (all) =>
    all.extract({ left: 0, top: 0, width: image.width, height: image.height }),
  );
  return replaceImage(background, (below) => below.composite(image));
}

/** Gets a decoded picture ready for the screen. Frees `image`. */
export function screenImage(image: NativeImage): NativeImage {
  const sharp = replaceImage(image, sharpened);
  return sharp.info().hasAlpha ? replaceImage(sharp, onChecker) : sharp;
}

/** A darker copy of a part of a picture. */
export function darkenedPart(
  image: NativeImage,
  part: { left: number; top: number; width: number; height: number },
  brightness: number,
): NativeImage {
  const black = replaceImage(NativeImage.fromRgba(new Uint8Array([0, 0, 0, 255]), 1, 1), (dot) =>
    dot.resize({ width: part.width, height: part.height, kernel: "nearest" }),
  );
  try {
    return replaceImage(image.extract(part), (shown) => shown.composite(black, { opacity: 1 - brightness ** GAMMA }));
  } finally {
    black.dispose();
  }
}
