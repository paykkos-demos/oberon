import { readFileSync } from "node:fs";
import { NativeImage } from "@opentui/core";
import { coverSize, type SceneSize } from "./scene-size";
import { moonPicture, starsPicture, uranusPicture } from "../shared/asset-paths";

export interface Layer {
  width: number;
  height: number;
  pixels: Float32Array;
}

export interface SceneLayers {
  stars: Layer;
  uranus: Layer;
  moon: Layer;
}

export const DRIFT_MARGIN = 1.2;
const URANUS_SIZE = 1.02;
const MOON_SIZE = 0.5;

export function loadLayer(file: string, width: number, height: number): Layer {
  const original = NativeImage.decode(readFileSync(file));
  const resized = original.resize({ width, height, kernel: "area" });
  const { data } = resized.raw("rgba8");
  const pixels = new Float32Array(width * height * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = data[i + 3] / 255;
    pixels[i] = data[i] * alpha;
    pixels[i + 1] = data[i + 1] * alpha;
    pixels[i + 2] = data[i + 2] * alpha;
    pixels[i + 3] = alpha;
  }
  resized.dispose();
  original.dispose();
  return { width, height, pixels };
}

/** The pictures for frames of a size, large enough to fill them. */
export function loadSceneLayers(frame: SceneSize): SceneLayers {
  const { width, height } = coverSize(frame);
  const square = (file: string, size: number) => loadLayer(file, Math.round(size * height), Math.round(size * height));
  return {
    stars: loadLayer(starsPicture, Math.round(width * DRIFT_MARGIN), Math.round(height * DRIFT_MARGIN)),
    uranus: square(uranusPicture, URANUS_SIZE),
    moon: square(moonPicture, MOON_SIZE),
  };
}
