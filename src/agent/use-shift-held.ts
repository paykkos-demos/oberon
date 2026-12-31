import { useEffect, useRef, useState } from "react";
import { useKeyboard, useRenderer } from "@opentui/react";
import { useModifierReports } from "../editor/use-modifier-reports";

/** How long no key was pressed before Shift counts. While someone types, it only makes a capital letter. */
export const TYPING_PAUSE_MS = 400;

const SHIFT_KEYS = ["leftshift", "rightshift"];
const OTHER_MODIFIER = /^(left|right)(ctrl|alt|super|hyper|meta)$/;
/** Keys that nobody types with Option held, on any common keyboard. */
const WITHOUT_OPTION = /^(?:[a-z0-9äöüß .,!?'"-]|[a-z]{2,})$/i;

/**
 * Whether Shift is held on its own, while `active`. Terminals only tell that in a mode in which characters typed with
 * Option can get lost, such as `@`. So it is off while the user types, and stays off as long as Option may be held.
 */
export function useShiftHeld(active: boolean): boolean {
  const renderer = useRenderer();
  const reportModifiers = useModifierReports();
  const [isHeld, setHeld] = useState(false);
  const lastKeyRef = useRef(-Infinity);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const reportAfterPause = () => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => reportModifiers(true), TYPING_PAUSE_MS);
  };
  const stopReports = () => {
    clearTimeout(timerRef.current);
    reportModifiers(false);
  };

  useKeyboard(
    (key) => {
      if (!active) return;
      const isPress = key.eventType !== "release";
      if (SHIFT_KEYS.includes(key.name)) {
        setHeld(isPress && performance.now() - lastKeyRef.current >= TYPING_PAUSE_MS);
      } else if (isPress) {
        setHeld(false);
        if (OTHER_MODIFIER.test(key.name) && !key.name.endsWith("alt")) return;
        stopReports();
        lastKeyRef.current = performance.now();
        if (!key.meta && !key.name.endsWith("alt") && WITHOUT_OPTION.test(key.name)) reportAfterPause();
      }
    },
    { release: true },
  );

  useEffect(() => {
    if (!active) return;
    const release = () => setHeld(false);
    const timer = setTimeout(() => reportModifiers(true), TYPING_PAUSE_MS);
    timerRef.current = timer;
    renderer.on("blur", release);
    return () => {
      renderer.off("blur", release);
      clearTimeout(timer);
      clearTimeout(timerRef.current);
      reportModifiers(false);
      release();
    };
  }, [active, renderer, reportModifiers]);

  return isHeld;
}
