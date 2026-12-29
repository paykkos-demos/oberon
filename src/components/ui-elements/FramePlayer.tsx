import { useEffect, useRef } from "react";
import { useAnimationTick, useRenderer } from "@opentui/react";
import { NativeImage, type ImageRenderable } from "@opentui/core";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { palette } from "../../theme";
import { hexToRgb, matchBlackPoint } from "../../utils/image-levels";

const FRAMES_DIR = join(dirname(fileURLToPath(import.meta.url)), "../../../assets/frames");

const FRAME_FPS = 30;

const DEFAULT_BACKGROUND_COLOR = "#000000";

const TARGET_BLACK: readonly [number, number, number] = hexToRgb(palette.background);

export interface FramePlayerProps {
  width: number;
  height: number;
  backgroundColor?: string;
}

interface Sweep {
  prescaled: NativeImage;
  timer: ReturnType<typeof setTimeout> | null;
  alive: boolean;
}

export function FramePlayer({ width, height, backgroundColor = DEFAULT_BACKGROUND_COLOR }: FramePlayerProps) {
  const renderer = useRenderer();
  const rowRefs = useRef<(ImageRenderable | null)[]>([]);
  const framesRef = useRef<Uint8Array[]>([]);
  const indexRef = useRef(0);
  const sweepRef = useRef<Sweep | null>(null);

  const stopSweep = () => {
    const sweep = sweepRef.current;
    if (!sweep) return;
    sweep.alive = false;
    if (sweep.timer !== null) {
      clearTimeout(sweep.timer);
      sweep.timer = null;
    }
    sweep.prescaled.dispose();
    sweepRef.current = null;
  };

  useEffect(() => {
    const names = readdirSync(FRAMES_DIR)
      .filter((name) => name.endsWith(".png"))
      .sort();
    framesRef.current = names.map((name) => readFileSync(join(FRAMES_DIR, name)));
    paintCurrentFrame();
    return () => {
      framesRef.current = [];
      stopSweep();
    };
  }, []);

  const paintCurrentFrame = () => {
    const frames = framesRef.current;
    if (frames.length === 0) return;

    const resolution = renderer.resolution;
    if (!resolution) return;

    stopSweep();

    const pixelWidth = Math.max(1, Math.round((width * resolution.width) / renderer.terminalWidth));
    const pixelHeight = Math.max(1, Math.round((height * resolution.height) / renderer.terminalHeight));

    const decoded = NativeImage.decode(frames[indexRef.current]);

    const pixels = decoded.raw("rgba8");
    matchBlackPoint(pixels.data, TARGET_BLACK);
    const frame = NativeImage.fromPixels(pixels.data, pixels.width, pixels.height, {
      format: "rgba8",
      alpha: "straight",
    });
    decoded.dispose();

    const prescaled = frame.resize({ width: pixelWidth, height: pixelHeight, kernel: "triangle" });
    frame.dispose();

    const tickPeriodMs = 1000 / FRAME_FPS;
    const rowGapMs = tickPeriodMs / height;
    const sweepStart = performance.now();

    const rowHeight = pixelHeight / height;
    const sweep: Sweep = { prescaled, timer: null, alive: true };
    sweepRef.current = sweep;

    const assignRow = (row: number) => {
      if (!sweep.alive) return;
      if (row >= height) {
        sweepRef.current = null;
        prescaled.dispose();
        return;
      }
      const top = Math.round(row * rowHeight);
      const bottom = Math.round((row + 1) * rowHeight);
      const strip = prescaled.extract({ left: 0, top, width: pixelWidth, height: Math.max(1, bottom - top) });
      const renderable = rowRefs.current[row];
      if (renderable) renderable.source = strip;
      const nextRowAt = sweepStart + (row + 1) * rowGapMs;
      const delay = Math.max(0, nextRowAt - performance.now());
      sweep.timer = setTimeout(() => {
        sweep.timer = null;
        assignRow(row + 1);
      }, delay);
    };
    assignRow(0);
  };

  useAnimationTick(FRAME_FPS, () => {
    const frames = framesRef.current;
    if (frames.length === 0) return;
    indexRef.current = (indexRef.current + 1) % frames.length;
    paintCurrentFrame();
  });

  return (
    <box width={width} height={height} position="relative" backgroundColor={backgroundColor}>
      {Array.from({ length: height }, (_, row) => (
        <image
          key={row}
          ref={(el) => {
            rowRefs.current[row] = el;
          }}
          position="absolute"
          top={row}
          left={0}
          width={width}
          height={1}
          protocol="auto"
          fit="fill"
        />
      ))}
    </box>
  );
}
