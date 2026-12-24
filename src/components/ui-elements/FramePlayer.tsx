/**
 * The frames-based video player.
 *
 * The native `<video>` renderable decodes and clocks the media in a native scene
 * node, but on some terminals (iTerm2) that path repaints each frame line-by-line
 * and the video "flickers". This component sidesteps that entirely: it plays a
 * pre-extracted sequence of PNG frames through an `<image>` renderable, the same
 * pipeline the file-tree icons use, which repaints cleanly.
 *
 * The frames are pre-extracted to `assets/frames/` by the `extract-frames.ts`
 * tooling, so nothing is decoded on the fly. This component loads every frame's
 * PNG bytes into memory once, on mount, and keeps them resident.
 *
 * A single image renderable sits on a black, border-less panel. It stays visible
 * permanently and always holds the current frame: assigning a new source never
 * blanks it, because the previously committed frame stays on screen until the
 * next one is fully decoded. So the screen always shows a fully decoded frame and
 * the terminal background is never visible, not even for a millisecond.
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

/** Literal black, so the panel behind the image is never the terminal background. */
const PANEL_BLACK = "#000000";

export interface FramePlayerProps {
  /** The width of the player, in terminal cells. */
  width: number;
  /** The height of the player, in terminal cells. */
  height: number;
}

/**
 * Plays a pre-extracted sequence of PNG frames on an endless loop.
 *
 * A single image renderable — the foreground — sits on a black, border-less panel
 * and stays visible permanently, always holding the current frame. Each tick the
 * next frame is assigned to it; the previously committed frame stays on screen
 * until the incoming one is fully decoded, so the terminal background is never
 * exposed.
 *
 * The frames live in memory for the lifetime of the component: a ref holds every
 * frame's PNG bytes, loaded once on mount. An animation tick at the source's frame
 * rate steps the playhead and hands the next frame to the renderable. When the
 * component unmounts the bytes are dropped and the renderable is destroyed, so
 * all frame data leaves RAM.
 */
export function FramePlayer({ width, height }: FramePlayerProps) {
  const imageRef = useRef<ImageRenderable>(null);
  const framesRef = useRef<Uint8Array[]>([]);
  const indexRef = useRef(0);

  // Load every frame's bytes into memory once, on mount, and hand the first frame
  // to the renderable. On unmount the bytes are dropped so the video is
  // fully out of RAM.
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

  // Advance the playhead one frame per tick and hand the new frame to the
  // renderable. Assigning a new source never blanks it — the previously committed
  // frame stays on screen until the next one is fully decoded — so the screen
  // never shows the terminal background.
  useAnimationTick(FRAME_FPS, () => {
    const frames = framesRef.current;
    if (frames.length === 0) return;
    indexRef.current = (indexRef.current + 1) % frames.length;
    const frame = frames[indexRef.current];
    const image = NativeImage.decode(frame);
    const renderable = imageRef.current;
    if (renderable) renderable.source = image;
  });

  return (
    <box
      width={width}
      height={height}
      position="relative"
      backgroundColor={PANEL_BLACK}
    >
      <image
        ref={imageRef}
        position="absolute"
        top={0}
        left={0}
        width={width}
        height={height}
        protocol="auto"
        fit="fit"
      />
    </box>
  );
}
