import { useEffect, useRef, useState } from "react";

export const TOOLTIP_DELAY_MS = 3000;

/** Shows a tooltip once the pointer has rested on an element for a while. `onShow` is for a tooltip that is drawn elsewhere. */
export function useTooltip(onShow?: () => void): { visible: boolean; wait: () => void; hide: () => void } {
  const [visible, setVisible] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const hide = () => {
    clearTimeout(timerRef.current);
    setVisible(false);
  };
  const wait = () => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setVisible(true);
      onShow?.();
    }, TOOLTIP_DELAY_MS);
  };
  useEffect(() => () => clearTimeout(timerRef.current), []);

  return { visible, wait, hide };
}
