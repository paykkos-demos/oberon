import { useEffect, useRef } from "react";
import { NativeImagePool, type ImageRenderable } from "@opentui/core";
import { useRenderer } from "@opentui/react";
import { useLatest } from "../shared/use-latest";
import { Crt } from "./crt";
import { loadSceneLayers } from "./layers";
import { createPicture, drawScene } from "./scene";
import { sceneSize, type SceneSize } from "./scene-size";

const FRAMES_PER_SECOND = 30;

function createPlayer({ width, height }: SceneSize) {
  const layers = loadSceneLayers(width, height);
  const picture = createPicture(width, height);
  const crt = new Crt(width, height);
  const output = new Uint8Array(width * height * 4);
  const pool = new NativeImagePool({ width, height });
  return {
    width,
    height,
    draw(image: ImageRenderable, seconds: number) {
      drawScene(picture, layers, seconds);
      crt.show(picture, seconds, output);
      const frame = pool.publishPixels(output, { alpha: "opaque" });
      if (!frame) return;
      image.source = frame;
      frame.dispose();
    },
    dispose: () => pool.dispose(),
  };
}

export interface WelcomeSceneProps {
  width: number;
  height: number;
}

export function WelcomeScene({ width, height }: WelcomeSceneProps) {
  const renderer = useRenderer();
  const imageRef = useRef<ImageRenderable>(null);
  // A new size must not restart the animation.
  const cellsRef = useLatest({ width, height });

  useEffect(() => {
    let player: ReturnType<typeof createPlayer> | undefined;
    let seconds = 0;
    const stop = renderer.onAnimationTick(FRAMES_PER_SECOND, (deltaTime) => {
      const image = imageRef.current;
      if (!image) return;
      const size = sceneSize(cellsRef.current.width, cellsRef.current.height, renderer);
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
  }, [renderer, cellsRef]);

  return <image ref={imageRef} width={width} height={height} fit="fill" />;
}
