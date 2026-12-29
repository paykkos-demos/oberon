import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { MouseEvent, OptimizedBuffer, ScrollBarRenderable, SliderRenderable } from "@opentui/core";
import { NO_HOVER, partColor, type ScrollBarHover } from "../shared/scroll-bar";
import { palette } from "../shared/theme";
import { paintSlimTrack, partAt } from "./editor-scroll-bars";
import { useLatest } from "../shared/use-latest";

interface BarOptionsInput {
  verticalBarRef: RefObject<ScrollBarRenderable | null>;
  horizontalBarRef: RefObject<ScrollBarRenderable | null>;
  focused: boolean;
  surface: string;
  onSelect: () => void;
}

export function useBarOptions({ verticalBarRef, horizontalBarRef, focused, surface, onSelect }: BarOptionsInput) {
  const [hover, setHover] = useState<ScrollBarHover>(NO_HOVER);
  const draggingRef = useRef(false);
  const onSelectRef = useLatest(onSelect);

  const vertical = useMemo(() => {
    const onMouse = (event: MouseEvent) => {
      if (event.type === "down") onSelectRef.current();

      const target = event.currentTarget;
      const bar = [verticalBarRef.current, horizontalBarRef.current].find((each) => each && target?.parent === each);
      if (!bar) return;
      if (event.type === "down") draggingRef.current = event.button === 0 && target === bar.slider;
      if (event.type === "up") draggingRef.current = false;
      const part = draggingRef.current ? "thumb" : event.type === "out" ? null : partAt(bar, event);
      const axis = bar.orientation === "vertical" ? "y" : "x";
      setHover((current) => (current[axis] === part ? current : { ...current, [axis]: part }));
    };
    const foregroundColor = partColor("thumb", null, focused);
    return {
      arrowOptions: { foregroundColor, onMouse },
      trackOptions: { backgroundColor: palette.muted, foregroundColor, onMouse },
    };
  }, [focused, onSelectRef, verticalBarRef, horizontalBarRef]);

  const horizontal = useMemo(
    () => ({
      arrowOptions: vertical.arrowOptions,
      trackOptions: {
        ...vertical.trackOptions,
        marginLeft: 1,
        marginRight: 1,
        renderAfter(this: SliderRenderable, buffer: OptimizedBuffer) {
          paintSlimTrack(this, buffer, surface);
        },
      },
    }),
    [vertical, surface],
  );

  useEffect(() => {
    for (const [bar, hovered] of [
      [verticalBarRef.current, hover.y],
      [horizontalBarRef.current, hover.x],
    ] as const) {
      if (!bar) continue;
      bar.startArrow.foregroundColor = partColor("start", hovered, focused);
      bar.endArrow.foregroundColor = partColor("end", hovered, focused);
      bar.slider.foregroundColor = partColor("thumb", hovered, focused);
    }
  }, [hover, focused, verticalBarRef, horizontalBarRef]);

  return { vertical, horizontal };
}
