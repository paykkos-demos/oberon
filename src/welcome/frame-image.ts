import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { NativeImage } from "@opentui/core";
import { framesFolder } from "../shared/asset-folders";
import { palette } from "../shared/theme";
import { hexToRgb, matchBlackPoint } from "./image-levels";

const TARGET_BLACK = hexToRgb(palette.background);

export function loadFrames(): Uint8Array[] {
  return readdirSync(framesFolder)
    .filter((name) => name.endsWith(".png"))
    .sort()
    .map((name) => readFileSync(join(framesFolder, name)));
}

export function renderFrame(png: Uint8Array, width: number, height: number): NativeImage {
  const decoded = NativeImage.decode(png);
  const pixels = decoded.raw("rgba8");
  matchBlackPoint(pixels.data, TARGET_BLACK);
  const frame = NativeImage.fromPixels(pixels.data, pixels.width, pixels.height, {
    format: "rgba8",
    alpha: "straight",
  });
  decoded.dispose();
  const scaled = frame.resize({ width, height, kernel: "triangle" });
  frame.dispose();
  return scaled;
}
