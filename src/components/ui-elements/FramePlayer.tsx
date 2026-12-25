/**
 * The frames-based video player, drawn row-by-row like a CRT.
 *
 * Each source frame is a PNG. On every tick we lift the frame's black point to
 * the palette's background level, prescale that PNG to the exact pixel size the
 * video area needs, slice the prescaled image into one row per terminal row,
 * and hand each row to its own `<image>` renderable. The rows all live under a
 * single parent container and are updated after another, the gap between rows
 * computed from the tick period, so the frame is written top-to-bottom in a
 * staggered sweep rather than blitted in one shot.
 */
import { useEffect, useRef } from "react";
import { useAnimationTick, useRenderer } from "@opentui/react";
import { NativeImage, type ImageRenderable } from "@opentui/core";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { palette } from "../../theme";
import { hexToRgb, matchBlackPoint } from "../../utils/image-levels";

/**
 * Absolute path to the frames directory. Resolved from this module's URL so it
 * works no matter what the process's working directory is when the app starts.
 */
const FRAMES_DIR = join(dirname(fileURLToPath(import.meta.url)), "../../../assets/frames");

/**
 * The source video's frame rate. The playback cadence matches it exactly: each
 * animation tick advances the playhead by one frame, so a 30 fps source plays at
 * 30 fps rather than at some fixed rate that would drift out of step with it.
 */
const FRAME_FPS = 30;

/** The default flicker color: literal black, so the panel behind the image is never the terminal background. */
const DEFAULT_BACKGROUND_COLOR = "#000000";

/**
 * The color each frame's black point is lifted to before display: the palette's
 * background. Measuring the target from the palette keeps the video's blacks on
 * the same level as the app's background instead of pure black.
 */
const TARGET_BLACK: readonly [number, number, number] = hexToRgb(palette.background);

export interface FramePlayerProps {
  /** The width of the player, in terminal cells. */
  width: number;
  /** The height of the player, in terminal cells. */
  height: number;
  /**
   * The color shown in the panel behind the frame, in any CSS color syntax.
   * This is the color that flickers through during the staggered sweep, so the
   * default is literal black.
   */
  backgroundColor?: string;
}

/**
 * One in-flight top-to-bottom sweep: the prescaled image being sliced, the timer
 * that advances it, and a flag so the chain can be cancelled cleanly. A sweep is
 * only ever released once its chain has finished, so the image is never disposed
 * underneath a pending row assignment.
 */
interface Sweep {
  prescaled: NativeImage;
  timer: ReturnType<typeof setTimeout> | null;
  alive: boolean;
}

/**
 * Plays a pre-extracted sequence of PNG frames on an endless loop, one row at a
 * time.
 *
 * Every frame's bytes are loaded into memory once, on mount. On each animation
 * tick the playhead advances one frame; the incoming PNG's black point is first
 * lifted to the palette's background level, then the image is prescaled to the
 * exact pixel size the video area needs, sliced into one row per terminal row,
 * and each row is assigned to its own `<image>` renderable. The rows are updated
 * after another, the gap between them computed from the tick period, so the frame
 * is written as a staggered top-to-bottom sweep.
 *
 * The color that shows through in the panel behind the rows — the color that
 * flickers during the sweep — is the `backgroundColor` option, defaulting to
 * literal black.
 *
 * When the component unmounts the bytes are dropped, the sweep is cancelled and
 * the renderables are destroyed, so the video is fully out of RAM afterwards.
 */
export function FramePlayer({ width, height, backgroundColor = DEFAULT_BACKGROUND_COLOR }: FramePlayerProps) {
  const renderer = useRenderer();
  const rowRefs = useRef<(ImageRenderable | null)[]>([]);
  const framesRef = useRef<Uint8Array[]>([]);
  const indexRef = useRef(0);
  // The sweep currently slicing the incoming frame into rows. Only one sweep runs
  // at a time; a new tick cancels any leftover one before replacing its image.
  const sweepRef = useRef<Sweep | null>(null);

  // Cancel the running sweep and release the prescaled image it was using.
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

  // Load every frame's bytes into memory once, on mount, and paint the first
  // frame. On unmount the bytes are dropped, the sweep is cancelled and the
  // renderables are destroyed, so the video is fully out of RAM afterwards.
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Paint the current frame: lift its black point to the palette's background
  // level, prescale the PNG to the exact pixel size the video area needs, slice
  // it into one row per terminal row, and hand each row to its own renderable,
  // the gap between rows computed from the tick period, so the frame is written
  // as a staggered top-to-bottom sweep.
  const paintCurrentFrame = () => {
    const frames = framesRef.current;
    if (frames.length === 0) return;

    const resolution = renderer.resolution;
    if (!resolution) return;

    // Release any leftover sweep from a previous tick before replacing its image.
    stopSweep();

    // The exact pixel size the video area needs: the terminal's pixel resolution
    // spread over its cells, times the player's cell count.
    const pixelWidth = Math.max(1, Math.round((width * resolution.width) / renderer.terminalWidth));
    const pixelHeight = Math.max(1, Math.round((height * resolution.height) / renderer.terminalHeight));

    const decoded = NativeImage.decode(frames[indexRef.current]);

    // Adjust the frame before display: remap its [black, 255] range onto
    // [palette background, 255], so the video's blacks sit on the same level as
    // the app's background instead of pure black.
    const pixels = decoded.raw("rgba8");
    matchBlackPoint(pixels.data, TARGET_BLACK);
    const frame = NativeImage.fromPixels(pixels.data, pixels.width, pixels.height, {
      format: "rgba8",
      alpha: "straight",
    });
    decoded.dispose();

    const prescaled = frame.resize({ width: pixelWidth, height: pixelHeight, kernel: "triangle" });
    frame.dispose();

    // The whole sweep has to fit inside one tick period, or the next tick cancels
    // it before the last rows are ever assigned. Spread the rows evenly across the
    // tick period on an absolute schedule anchored at the sweep start, and schedule
    // each row at its own absolute offset rather than waiting out the gap from the
    // previous row, so the per-row work time never accumulates into the stagger.
    const tickPeriodMs = 1000 / FRAME_FPS;
    const rowGapMs = tickPeriodMs / height;
    const sweepStart = performance.now();

    const rowHeight = pixelHeight / height;
    const sweep: Sweep = { prescaled, timer: null, alive: true };
    sweepRef.current = sweep;

    const assignRow = (row: number) => {
      if (!sweep.alive) return;
      if (row >= height) {
        // The last row is assigned; the sweep for this frame is complete, so the
        // prescaled image is no longer needed and can be released.
        sweepRef.current = null;
        prescaled.dispose();
        return;
      }
      const top = Math.round(row * rowHeight);
      const bottom = Math.round((row + 1) * rowHeight);
      const strip = prescaled.extract({ left: 0, top, width: pixelWidth, height: Math.max(1, bottom - top) });
      const renderable = rowRefs.current[row];
      if (renderable) renderable.source = strip;
      // Wait until this row's absolute slot on the sweep timeline before assigning
      // the next one, so the rows are updated one after another at an even gap and
      // the sweep always completes within the tick period.
      const nextRowAt = sweepStart + (row + 1) * rowGapMs;
      const delay = Math.max(0, nextRowAt - performance.now());
      sweep.timer = setTimeout(() => {
        sweep.timer = null;
        assignRow(row + 1);
      }, delay);
    };
    assignRow(0);
  };

  // Advance the playhead one frame per tick and repaint the rows after another.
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
