import { useEffect, useState } from "react";
import { loadPicture, pictureProblem, type Picture } from "./load-picture";

/** Loads a picture again whenever its path or text changes, and frees it when it is no longer shown. */
export function usePicture(path: string, svg: string | null): { picture: Picture | null; problem: string | null } {
  const [picture, setPicture] = useState<Picture | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    loadPicture(path, svg).then(
      (loaded) => {
        if (!isCurrent) return loaded.image.dispose();
        setPicture(loaded);
        setProblem(null);
      },
      (error) => {
        if (!isCurrent) return;
        setPicture(null);
        setProblem(pictureProblem(error));
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [path, svg]);

  // The element on screen holds the image on its own, so this takes nothing away from it.
  useEffect(() => () => picture?.image.dispose(), [picture]);

  return { picture, problem };
}
