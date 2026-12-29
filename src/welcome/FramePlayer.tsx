import { useEffect, useRef } from "react";
import type { ImageRenderable } from "@opentui/core";
import { useAnimationTick, useRenderer } from "@opentui/react";
import { useLatest } from "../shared/use-latest";
import { loadFrames, renderFrame } from "./frame-image";
import { startRowSweep } from "./row-sweep";

const FRAME_FPS = 30;
const DEFAULT_BACKGROUND_COLOR = "#000000";

export interface FramePlayerProps {
  width: number;
  height: number;
  backgroundColor?: string;
}

export function FramePlayer({ width, height, backgroundColor = DEFAULT_BACKGROUND_COLOR }: FramePlayerProps) {
  const renderer = useRenderer();
  const rowRefs = useRef<(ImageRenderable | null)[]>([]);
  const framesRef = useRef<Uint8Array[]>([]);
  const indexRef = useRef(0);
  const stopSweepRef = useRef<() => void>(() => {});

  const showCurrentFrame = () => {
    const png = framesRef.current[indexRef.current];
    const { resolution, terminalWidth, terminalHeight } = renderer;
    if (!png || !resolution) return;

    stopSweepRef.current();
    const pixelWidth = Math.max(1, Math.round((width * resolution.width) / terminalWidth));
    const pixelHeight = Math.max(1, Math.round((height * resolution.height) / terminalHeight));
    stopSweepRef.current = startRowSweep({
      image: renderFrame(png, pixelWidth, pixelHeight),
      pixelWidth,
      pixelHeight,
      rows: height,
      durationMs: 1000 / FRAME_FPS,
      onRow: (row, strip) => {
        const renderable = rowRefs.current[row];
        if (renderable) renderable.source = strip;
      },
    });
  };

  const showCurrentFrameRef = useLatest(showCurrentFrame);

  useEffect(() => {
    framesRef.current = loadFrames();
    showCurrentFrameRef.current();
    return () => {
      framesRef.current = [];
      stopSweepRef.current();
    };
  }, [showCurrentFrameRef]);

  useAnimationTick(FRAME_FPS, () => {
    const count = framesRef.current.length;
    if (count === 0) return;
    indexRef.current = (indexRef.current + 1) % count;
    showCurrentFrame();
  });

  return (
    <box width={width} height={height} position="relative" backgroundColor={backgroundColor}>
      {Array.from({ length: height }, (_, row) => (
        <image
          key={row}
          ref={(element) => {
            rowRefs.current[row] = element;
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
