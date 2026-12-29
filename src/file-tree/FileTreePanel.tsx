import { useEffect, useRef, useState } from "react";
import { parseColor, type MouseEvent, type OptimizedBuffer, type RGBA, type ScrollBoxRenderable } from "@opentui/core";
import { iconSourceForDirectory, iconSourceForFile } from "../icons";
import { useRepaintToken } from "../shared/repaint-store";
import type { TreeEntry } from "./tree-store";
import { palette } from "../shared/theme";
import { isOnThumb, partColor, thumbSpan, type ScrollBarPart } from "../shared/scroll-bar";

export interface FileTreePanelProps {
  entries: TreeEntry[];
  openPaths: ReadonlySet<string>;
  selectedPaths: ReadonlySet<string>;
  cursorPath: string | null;
  width: number;
  focused: boolean;
  onToggle: (path: string) => void;
  onOpen: (path: string) => void;
  onRowClick: (path: string, modifiers: { shift: boolean; ctrl: boolean }) => void;
  onRowContextMenu: (path: string, x: number, y: number) => void;
  onSelect: () => void;
}

const ICON_WIDTH = 2;
const ICON_HEIGHT = 1;

const INDICATOR_WIDTH = 1;

const DOUBLE_CLICK_MS = 400;

function TreeRow({
  entry,
  background,
  selected,
  cursor,
  open,
  onToggle,
  onOpen,
  onRowClick,
  onRowContextMenu,
  onSelect,
}: {
  entry: TreeEntry;
  background: string;
  selected: boolean;
  cursor: boolean;
  open: boolean;
  onToggle: (path: string) => void;
  onOpen: (path: string) => void;
  onRowClick: (path: string, modifiers: { shift: boolean; ctrl: boolean }) => void;
  onRowContextMenu: (path: string, x: number, y: number) => void;
  onSelect: () => void;
}) {
  useRepaintToken();

  const surface = selected ? palette.surfaceHover : background;

  const nameColor = cursor
    ? palette.accent
    : entry.ignored
      ? palette.muted
      : palette.text;
  const indicatorColor = cursor ? palette.accent : palette.text;

  const source = entry.isDirectory
    ? iconSourceForDirectory(32, surface)
    : iconSourceForFile(entry.path, 32, surface);

  const lastClick = useRef(0);
  const handleClick = (event: MouseEvent) => {
    if (event.button === 2) {
      onRowContextMenu(entry.path, event.x, event.y);
      return;
    }

    const now = Date.now();
    const isPair = now - lastClick.current < DOUBLE_CLICK_MS;
    lastClick.current = isPair ? 0 : now;

    if (isPair) {
      if (entry.isDirectory) {
        onToggle(entry.path);
      } else {
        onOpen(entry.path);
      }
    }

    onRowClick(entry.path, {
      shift: event.modifiers.shift,
      ctrl: event.modifiers.ctrl,
    });
  };

  return (
    <box
      id={entry.path}
      flexDirection="row"
      paddingLeft={entry.depth * 2}
      gap={1}
      backgroundColor={surface}
      onMouseUp={handleClick}
    >
      <text
        fg={indicatorColor}
        width={INDICATOR_WIDTH}
        flexShrink={0}
        onMouseUp={(e) => {
          if (e.button === 2) {
            onRowContextMenu(entry.path, e.x, e.y);
          } else {
            onSelect();
            onRowClick(entry.path, {
              shift: e.modifiers.shift,
              ctrl: e.modifiers.ctrl,
            });
            onToggle(entry.path);
          }
          e.stopPropagation();
        }}
      >
        {entry.isDirectory ? (open ? "▾" : "▸") : " "}
      </text>
      <image
        source={source}
        protocol="auto"
        fit="fit"
        width={ICON_WIDTH}
        height={ICON_HEIGHT}
        flexShrink={0}
      />
      <text
        fg={nameColor}
        minWidth={Bun.stringWidth(entry.name)}
        flexGrow={1}
        flexShrink={0}
        wrapMode="none"
      >
        {entry.name}
      </text>
    </box>
  );
}

type ScrollBoxBar = ScrollBoxRenderable["verticalScrollBar"];

function partAt(bar: ScrollBoxBar, event: MouseEvent): ScrollBarPart | "track" | null {
  const { x, y, width, height } = bar;
  if (!bar.visible || event.x < x || event.x >= x + width || event.y < y || event.y >= y + height) return null;
  const vertical = bar.orientation === "vertical";
  const length = vertical ? height : width;
  const cell = vertical ? event.y - y : event.x - x;
  if (cell === 0) return "start";
  if (cell === length - 1) return "end";
  const range = bar.scrollSize - bar.viewportSize;
  return isOnThumb(cell - 1, thumbSpan(length - 2, bar.viewportSize, range, bar.scrollPosition)) ? "thumb" : "track";
}

function paintSlimTrack(bar: ScrollBoxBar, buffer: OptimizedBuffer, thumb: string, track: string, surface: RGBA): void {
  const length = bar.width - 2;
  const span = thumbSpan(length, bar.viewportSize, bar.scrollSize - bar.viewportSize, bar.scrollPosition);
  for (let i = 0; i < length; i++) {
    const char = i === 0 ? "▗" : i === length - 1 ? "▖" : "▄";
    buffer.setCell(bar.x + 1 + i, bar.y, char, parseColor(isOnThumb(i, span) ? thumb : track), surface);
  }
}

export function FileTreePanel({
  entries,
  openPaths,
  selectedPaths,
  cursorPath,
  width,
  focused,
  onToggle,
  onOpen,
  onRowClick,
  onRowContextMenu,
  onSelect,
}: FileTreePanelProps) {
  const borderColor = focused ? palette.highlight : palette.borderDim;
  const titleColor = focused ? palette.text : palette.textDim;
  const backgroundColor = focused ? palette.surfaceFocus : palette.panel;
  const trackColor = palette.muted;
  const scrollRef = useRef<ScrollBoxRenderable | null>(null);
  const [barHover, setBarHover] = useState<{ x: ScrollBarPart | null; y: ScrollBarPart | null }>({ x: null, y: null });
  const draggingRef = useRef<"x" | "y" | null>(null);

  const onScrollBoxMouse = (event: MouseEvent) => {
    const box = scrollRef.current;
    if (!box) return;
    const parts = { x: partAt(box.horizontalScrollBar, event), y: partAt(box.verticalScrollBar, event) };
    if (event.type === "down") {
      const pressed = parts.y !== null ? "y" : parts.x !== null ? "x" : null;
      const isTrack = pressed !== null && (parts[pressed] === "thumb" || parts[pressed] === "track");
      draggingRef.current = event.button === 0 && isTrack ? pressed : null;
    }
    if (event.type === "up") draggingRef.current = null;

    const next = { x: null, y: null } as typeof barHover;
    for (const axis of ["x", "y"] as const) {
      const part = parts[axis];
      if (draggingRef.current !== null) next[axis] = draggingRef.current === axis ? "thumb" : null;
      else if (event.type !== "out" && part !== "track") next[axis] = part;
    }
    setBarHover((hover) => (hover.x === next.x && hover.y === next.y ? hover : next));
  };

  const paintBars = (buffer: OptimizedBuffer) => {
    const box = scrollRef.current;
    if (!box) return;
    const surface = parseColor(backgroundColor);
    if (box.horizontalScrollBar.visible) {
      paintSlimTrack(box.horizontalScrollBar, buffer, partColor("thumb", barHover.x, focused), trackColor, surface);
    }
    for (const [bar, hovered, arrows] of [
      [box.horizontalScrollBar, barHover.x, "◀▶"],
      [box.verticalScrollBar, barHover.y, "▲▼"],
    ] as const) {
      if (!bar.visible || (hovered !== "start" && hovered !== "end")) continue;
      const x = hovered === "end" ? bar.x + bar.width - 1 : bar.x;
      const y = hovered === "end" ? bar.y + bar.height - 1 : bar.y;
      buffer.setCell(x, y, arrows[hovered === "start" ? 0 : 1]!, parseColor(partColor(hovered, hovered, focused)), surface);
    }
  };

  const barOptions = (hovered: ScrollBarPart | null) => ({
    showArrows: true,
    arrowOptions: { foregroundColor: partColor("start", null, focused) },
    trackOptions: { backgroundColor: trackColor, foregroundColor: partColor("thumb", hovered, focused) },
  });

  useEffect(() => {
    if (cursorPath !== null) {
      const box = scrollRef.current;
      if (!box) return;
      const left = box.scrollLeft;
      box.scrollChildIntoView(cursorPath, { align: "nearest" });
      box.scrollLeft = left;
    }
  }, [cursorPath]);

  return (
    <box
      border
      borderStyle="rounded"
      borderColor={borderColor}
      title=" file tree "
      titleColor={titleColor}
      titleAlignment="center"
      backgroundColor={backgroundColor}
      flexDirection="column"
      paddingX={1}
      paddingY={0}
      flexShrink={0}
      width={width}
      onMouseDown={onSelect}
      onMouseUp={onSelect}
      onMouseScroll={onSelect}
    >
      <scrollbox
        ref={scrollRef}
        scrollX
        scrollY
        flexGrow={1}
        onMouse={onScrollBoxMouse}
        verticalScrollbarOptions={barOptions(barHover.y)}
        horizontalScrollbarOptions={barOptions(barHover.x)}
      >
        {entries.map((entry) => (
          <TreeRow
            key={entry.path}
            entry={entry}
            background={backgroundColor}
            selected={selectedPaths.has(entry.path)}
            cursor={cursorPath === entry.path}
            open={openPaths.has(entry.path)}
            onToggle={onToggle}
            onOpen={onOpen}
            onRowClick={onRowClick}
            onRowContextMenu={onRowContextMenu}
            onSelect={onSelect}
          />
        ))}
      </scrollbox>
      <box position="absolute" left={-1} top={-1} width={1} height={1} renderAfter={paintBars} />
    </box>
  );
}
