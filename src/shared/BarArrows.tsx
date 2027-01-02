import { useLayoutEffect, useState, type RefObject } from "react";
import type { ScrollBarRenderable } from "@opentui/core";
import { createPortal, useRenderer } from "@opentui/react";
import { canShowPictures, decoded } from "../icons/ButtonIcon";
import { iconPng } from "../icons/rasterize";
import { cellSize } from "./cell-size";
import { useOwnBrightness } from "./overlay-store";
import { useRepaintToken } from "./repaint-store";
import { partColor, type ScrollBarPart } from "./scroll-bar";

/** Larger than other icons at rest, because they only have one cell. */
const SCALE = 0.8;

/** The middle of the horizontal thumb, which only fills the lower half of its row. */
const THUMB_CENTER = 0.75;

interface BarArrowsProps {
  barRef: RefObject<ScrollBarRenderable | null>;
  hovered: ScrollBarPart | null;
  focused: boolean;
  surface: string;
}

/** Draws icons over both arrows of a scrollbar. In a terminal without pictures, OpenTUI's own arrows stay visible. */
export function BarArrows({ barRef, hovered, focused, surface }: BarArrowsProps) {
  const renderer = useRenderer();
  const brightness = useOwnBrightness();
  const [bar, setBar] = useState<ScrollBarRenderable | null>(null);
  useRepaintToken();
  useLayoutEffect(() => setBar(barRef.current), [barRef]);
  if (!bar || !canShowPictures(renderer)) return null;

  const cell = cellSize(renderer);
  const isVertical = bar.orientation === "vertical";
  const [start, end] = isVertical ? ["barUp", "barDown"] : ["barLeft", "barRight"];
  const draw = (name: string, part: ScrollBarPart) => {
    const png = iconPng(name, Math.round(cell.height), {
      background: surface,
      color: partColor(part, hovered, focused),
      scale: hovered === part ? 1 : SCALE,
      aspect: cell.width / cell.height,
      centerY: isVertical ? undefined : THUMB_CENTER,
      brightness,
    });
    return <image source={png && decoded(png)} protocol="auto" fit="fill" position="absolute" top={0} left={0} width={1} height={1} />;
  };
  return (
    <>
      {createPortal(draw(start, "start"), bar.startArrow, null)}
      {createPortal(draw(end, "end"), bar.endArrow, null)}
    </>
  );
}
