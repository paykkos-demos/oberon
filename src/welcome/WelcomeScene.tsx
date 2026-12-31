import { useEffect, useRef } from "react";
import { NativeImagePool, type ImageRenderable } from "@opentui/core";
import { useRenderer } from "@opentui/react";
import { getBrightness } from "../shared/overlay-store";
import { Crt } from "./crt";
import { loadSceneLayers } from "./layers";
import { createPicture, drawScene } from "./scene";
import { sceneSize, type SceneSize } from "./scene-size";

const FRAMES_PER_SECOND = 30;

function createPlayer({ width, height }: SceneSize) {
  const layers = loadSceneLayers({ width, height });
  const picture = createPicture(width, height);
  const crt = new Crt(width, height);
  const output = new Uint8Array(width * height * 4);
  const pool = new NativeImagePool({ width, height });
  return {
    width,
    height,
    draw(image: ImageRenderable, seconds: number) {
      drawScene(picture, layers, seconds);
      // Dimming the app behind a modal does not reach images.
      crt.show(picture, seconds, output, getBrightness());
      const frame = pool.publishPixels(output, { alpha: "opaque" });
      if (!frame) return;
      image.source = frame;
      frame.dispose();
    },
    dispose: () => pool.dispose(),
  };
}

/** In cells: the size of the whole window. */
export interface WelcomeSceneProps {
  width: number;
  height: number;
}

export function WelcomeScene({ width, height }: WelcomeSceneProps) {
  const renderer = useRenderer();
  const imageRef = useRef<ImageRenderable>(null);

  useEffect(() => {
    let player: ReturnType<typeof createPlayer> | undefined;
    let seconds = 0;
    const stop = renderer.onAnimationTick(FRAMES_PER_SECOND, (deltaTime) => {
      const image = imageRef.current;
      if (!image) return;
      const size = sceneSize(renderer);
      // Only the pictures are loaded again. The animation goes on.
      if (player?.width !== size.width || player.height !== size.height) {
        player?.dispose();
        player = createPlayer(size);
      }
      player.draw(image, seconds);
      seconds += deltaTime / 1000;
    });
    return () => {
      stop();
      player?.dispose();
    };
  }, [renderer]);

  return <image ref={imageRef} width={width} height={height} fit="fill" />;
}
