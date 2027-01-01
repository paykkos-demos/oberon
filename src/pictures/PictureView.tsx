import { useLayoutEffect, useRef, useState } from "react";
import type { BoxRenderable, MouseEvent, ScrollBarRenderable } from "@opentui/core";
import { useRenderer } from "@opentui/react";
import { wheelDirection } from "../editor/wheel";
import { cellSize } from "../shared/cell-size";
import { IconButton } from "../shared/IconButton";
import { useRepaintToken } from "../shared/repaint-store";
import { ScrollArea } from "../shared/ScrollArea";
import { syncBar } from "../shared/scroll-bar-element";
import { palette } from "../shared/theme";
import { PictureBar, TextSwitch } from "./PictureBar";
import type { PictureSettings } from "./picture-files";
import { PictureImage } from "./PictureImage";
import { layoutPicture, zoomStep } from "./picture-layout";
import { usePicture } from "./use-picture";

const WHEEL_STEP = { x: 4, y: 2 };

export interface PictureViewProps {
  path: string;
  /** The text of an SVG, or null for other pictures. */
  svg: string | null;
  settings: PictureSettings;
  focused: boolean;
  onSettings: (settings: Partial<PictureSettings>) => void;
  onSelect: () => void;
}

/** Shows a picture instead of text, with buttons for its size. */
export function PictureView({ path, svg, settings, focused, onSettings, onSelect }: PictureViewProps) {
  const renderer = useRenderer();
  const { picture, problem } = usePicture(path, svg);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const areaRef = useRef<BoxRenderable>(null);
  const verticalBarRef = useRef<ScrollBarRenderable | null>(null);
  const horizontalBarRef = useRef<ScrollBarRenderable | null>(null);
  const syncingRef = useRef(false);

  // The size of a cell can change too.
  useRepaintToken();
  const isReady = picture !== null && area.width > 1 && area.height > 1;
  const layout = isReady ? layoutPicture({ picture, cell: cellSize(renderer), area, settings }) : null;

  // Several turns of the wheel can come before the next render, and each goes on from the one before.
  const scrollRef = useRef({ x: 0, y: 0 });
  useLayoutEffect(() => {
    if (layout) scrollRef.current = { ...layout.scroll };
    syncingRef.current = true;
    syncBar(verticalBarRef.current, layout?.full.height ?? 0, layout?.shown.height ?? 0, layout?.scroll.y ?? 0);
    syncBar(horizontalBarRef.current, layout?.full.width ?? 0, layout?.shown.width ?? 0, layout?.scroll.x ?? 0);
    syncingRef.current = false;
  });

  const scrollTo = (axis: "x" | "y", position: number) => {
    if (syncingRef.current || !layout) return;
    scrollRef.current[axis] = position;
    const side = axis === "x" ? "width" : "height";
    const center = (position + layout.shown[side] / 2) / layout.full[side];
    onSettings(axis === "x" ? { centerX: center } : { centerY: center });
  };
  const scrollWithWheel = (event: MouseEvent) => {
    const direction = wheelDirection(event);
    if (!direction || !layout) return;
    const axis = direction === "left" || direction === "right" ? "x" : "y";
    const side = axis === "x" ? "width" : "height";
    const step = direction === "left" || direction === "up" ? -WHEEL_STEP[axis] : WHEEL_STEP[axis];
    const last = layout.full[side] - layout.shown[side];
    scrollTo(axis, Math.max(0, Math.min(scrollRef.current[axis] + step, last)));
  };
  const zoom = (direction: 1 | -1) => {
    if (layout) onSettings({ zoom: zoomStep(layout.scale, direction) });
  };

  return (
    <box flexDirection="column" flexGrow={1} flexShrink={1} flexBasis={0} minHeight={0}>
      <PictureBar picture={picture}>
        {layout && (
          <>
            <IconButton icon="−" label="Zoom out" active={false} onPress={() => zoom(-1)} />
            <text fg={palette.textDim} width={5} textAlign="center" flexShrink={0} selectable={false}>
              {`${Math.round(layout.scale * 100)}%`}
            </text>
            <IconButton icon="+" label="Zoom in" active={false} onPress={() => zoom(1)} />
            <IconButton
              icon="fit"
              label="Fit into the panel"
              active={settings.zoom === null}
              onPress={() => onSettings({ zoom: null, centerX: 0.5, centerY: 0.5 })}
            />
          </>
        )}
        {svg !== null && <TextSwitch showsText={false} onToggle={() => onSettings({ showsText: true })} />}
      </PictureBar>
      <box
        ref={areaRef}
        flexDirection="column"
        flexGrow={1}
        flexShrink={1}
        flexBasis={0}
        minHeight={0}
        onSizeChange={() => {
          const { width, height } = areaRef.current ?? area;
          setArea({ width, height });
        }}
        onMouseScroll={scrollWithWheel}
      >
        <ScrollArea
          verticalBarRef={verticalBarRef}
          horizontalBarRef={horizontalBarRef}
          focused={focused}
          surface={focused ? palette.surfaceFocus : palette.panel}
          onSelect={onSelect}
          onScrollVertical={(position) => scrollTo("y", position)}
          onScrollHorizontal={(position) => scrollTo("x", position)}
        >
          <box flexGrow={1} minHeight={0} alignItems="center" justifyContent="center" overflow="hidden">
            {problem !== null && <text fg={palette.muted}>{problem}</text>}
            {picture && layout && <PictureImage picture={picture} layout={layout} />}
          </box>
        </ScrollArea>
      </box>
    </box>
  );
}
