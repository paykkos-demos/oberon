import { useEffect, useRef } from "react";
import type { ImageRenderable } from "@opentui/core";
import { useBrightness } from "../shared/overlay-store";
import { useRepaintStore } from "../shared/repaint-store";
import type { Picture } from "./load-picture";
import { darkenedPart } from "./picture-image";
import { visiblePart, type PictureLayout } from "./picture-layout";

/**
 * Draws the visible part of a picture. While scrolling, only the part changes and not the source, so the terminal does not
 * get the picture again.
 */
export function PictureImage({ picture, layout }: { picture: Picture; layout: PictureLayout }) {
  const imageRef = useRef<ImageRenderable>(null);
  const drawnRef = useRef("");
  const pictureRef = useRef<Picture | null>(null);
  const brightness = useBrightness();
  // After a resize, the terminal needs a new object to draw it again.
  const token = useRepaintStore((state) => state.token);

  useEffect(() => {
    const element = imageRef.current;
    if (!element) return;
    const part = visiblePart(layout, picture.image);
    const isDimmed = brightness < 1;
    const key = `${token}:${brightness}${isDimmed ? JSON.stringify(part) : ""}`;
    if (pictureRef.current !== picture || drawnRef.current !== key) {
      // Dimming the app behind a menu does not reach images.
      const source = isDimmed ? darkenedPart(picture.image, part, brightness) : picture.image.clone();
      element.source = source;
      source.dispose();
      pictureRef.current = picture;
      drawnRef.current = key;
    }
    element.crop = isDimmed ? undefined : part;
  }, [picture, layout, brightness, token]);

  return <image ref={imageRef} fit="fill" width={layout.shown.width} height={layout.shown.height} flexShrink={0} />;
}
