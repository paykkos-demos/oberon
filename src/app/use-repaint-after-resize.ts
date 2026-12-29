import { useEffect, useRef } from "react";
import { useOnResize } from "@opentui/react";
import { bumpRepaint } from "../shared/repaint-store";

const RESIZE_SETTLE_MS = 100;

export function useRepaintAfterResize(): void {
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useOnResize(() => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(bumpRepaint, RESIZE_SETTLE_MS);
  });

  useEffect(() => () => clearTimeout(timerRef.current), []);
}
