import { useEffect } from "react";
import type { CliRenderer } from "@opentui/core";
import { useRenderer } from "@opentui/react";
import { bumpRepaint } from "../shared/repaint-store";

const isPixelSize = (sequence: string) => sequence.startsWith("\x1b[4;") && sequence.endsWith("t");

/** OpenTUI only asks when the number of cells changes, and has no public function for it. */
function askForPixelSize(renderer: CliRenderer): void {
  (renderer as unknown as { queryPixelResolution?: () => void }).queryPixelResolution?.();
}

/**
 * Keeps the size of a cell in pixels right, which pictures need for their shape. A terminal can change it without changing the
 * number of cells: the bundled one starts with a guess until its window is open, and a window can move to another screen.
 */
export function usePixelSize(): void {
  const renderer = useRenderer();

  useEffect(() => {
    let known = JSON.stringify(renderer.resolution);
    const onReport = (sequence: string) => {
      if (isPixelSize(sequence)) {
        // OpenTUI reads the same report right after this.
        setTimeout(() => {
          const current = JSON.stringify(renderer.resolution);
          if (current !== known) bumpRepaint();
          known = current;
        });
      }
      return false;
    };
    const ask = () => askForPixelSize(renderer);
    renderer.prependInputHandler(onReport);
    process.on("SIGWINCH", ask);
    // Windows does not send that signal. By now, the window has its size.
    ask();
    return () => {
      renderer.removeInputHandler(onReport);
      process.off("SIGWINCH", ask);
    };
  }, [renderer]);
}
