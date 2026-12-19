/**
 * The frames-based video player.
 *
 * The native `<video>` renderable decodes and clocks the media in a native scene
 * node, but on some terminals (iTerm2) that path repaints each frame line-by-line
 * and the video "flickers". This component sidesteps that entirely: it plays a
 * pre-extracted sequence of PNG frames through the `<image>` renderable, the same
 * pipeline the file-tree icons use, which repaints cleanly.
 *
 * The frames are pre-extracted to `assets/frames/` by the `extract-frames.ts`
 * tooling, so nothing is decoded on the fly. This component loads every frame's
 * PNG bytes into memory once, on mount, and keeps them resident. An animation tick
 * at the source's frame rate advances the playhead; each tick decodes the current
 * frame's bytes into a fresh `NativeImage` and hands it to the `<image>` via a
 * ref, so the playback never waits on a React re-render.
 *
 * The sequence loops endlessly. When the component unmounts — the user activates
 * Continue and the view navigates away — the frame bytes are dropped and the
 * renderable is destroyed, so the video is fully out of RAM afterwards.
 */
import { useEffect, useRef } from "react";
import { useAnimationTick } from "@opentui/react";
import { NativeImage, type ImageRenderable } from "@opentui/core";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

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

export interface FramePlayerProps {
  /** The width of the player, in terminal cells. */
  width: number;
  /** The height of the player, in terminal cells. */
  height: number;
}

/**
 * Plays a pre-extracted sequence of PNG frames on an endless loop.
 *
 * The frames live in memory for the lifetime of the component: a ref holds every
 * frame's PNG bytes, loaded once on mount. An animation tick at the source's frame
 * rate steps the playhead, and each tick decodes the current frame into a fresh
 * `NativeImage` and assigns it to the `<image>` renderable directly — a new object
 * reference each tick, which is what forces the renderable to reconfigure and
 * repaint. When the component unmounts the bytes are dropped and the renderable is
 * destroyed, so all frame data leaves RAM.
 */
export function FramePlayer({ width, height }: FramePlayerProps) {
  const imageRef = useRef<ImageRenderable>(null);
  const framesRef = useRef<Uint8Array[]>([]);
  const indexRef = useRef(0);

  // Load every frame's bytes into memory once, on mount, and show the first frame
  // right away. On unmount the bytes are dropped so the video is fully out of RAM.
  useEffect(() => {
    const names = readdirSync(FRAMES_DIR)
      .filter((name) => name.endsWith(".png"))
      .sort();
    framesRef.current = names.map((name) => readFileSync(join(FRAMES_DIR, name)));
    const image = imageRef.current;
    if (image && framesRef.current.length > 0) {
      image.source = NativeImage.decode(framesRef.current[0]);
    }
    return () => {
      framesRef.current = [];
    };
  }, []);

  // Advance the playhead one frame per tick and show it. The tick runs on the
  // renderer's shared animation clock, so the cadence matches the source's frame
  // rate rather than a fixed rate that could drift out of step with it.
  useAnimationTick(FRAME_FPS, () => {
    const image = imageRef.current;
    const frames = framesRef.current;
    if (!image || frames.length === 0) return;
    indexRef.current = (indexRef.current + 1) % frames.length;
    image.source = NativeImage.decode(frames[indexRef.current]);
  });

  return <image ref={imageRef} protocol="auto" fit="fit" width={width} height={height} />;
}