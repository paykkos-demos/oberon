import { useEffect, useState } from "react";
import fs from "node:fs";
import { loadPicture } from "../pictures/load-picture";
import { isPixelFile, isSvgFile } from "../pictures/picture-files";
import { isRegularFile } from "./file-info";
import type { PictureSize } from "./info-details";

const isPictureFile = (path: string) => (isPixelFile(path) || isSvgFile(path)) && isRegularFile(path);

/** Reads how large a picture is, for one path as long as the component is mounted. Returns null if it is no picture. */
export function usePictureSize(path: string): PictureSize | null {
  const [size, setSize] = useState<PictureSize | null>(() => (isPictureFile(path) ? "loading" : null));
  const isPicture = size !== null;

  useEffect(() => {
    if (!isPicture) return;
    let isCurrent = true;
    const read = async () => {
      const svg = isSvgFile(path) ? await fs.promises.readFile(path, "utf8") : null;
      const { image, width, height } = await loadPicture(path, svg);
      image.dispose();
      return { width, height };
    };
    void read()
      .catch(() => "unknown" as const)
      .then((result) => {
        if (isCurrent) setSize(result);
      });
    return () => {
      isCurrent = false;
    };
  }, [path, isPicture]);

  return size;
}
