/**
 * The file-tree panel element: a titled, bordered pane that lists entries as
 * icon + name rows.
 *
 * Each row pairs a Seti file icon (the icon set VSCode's Seti theme uses,
 * rasterized to PNG by `src/utils/icons`) with the name. The icon is painted
 * with OpenTUI's image pipeline; `protocol="auto"` lets the renderer pick the
 * best protocol the terminal supports (sixel where available, falling back to
 * block characters elsewhere).
 *
 * Folders carry an open/close indicator (`▸` closed, `▾` open) ahead of their
 * icon. A single click on the indicator toggles the folder, a double-click on a
 * folder row toggles it too, and a double-click on a file row opens it in the
 * editor. A single click on a row selects it, a shift+click extends the
 * selection from the anchor, and a ctrl+click toggles the row's membership in
 * the selection. The name's foreground is the cursor's channel — the row the
 * keyboard is on paints in the accent tone — except entries the repo's ignore
 * rules match (`.gitignore` and friends), which are dimmed to the muted tone,
 * VSCode-style, until the cursor lands on them.
 *
 * The panel has two visual states, decided by the parent via the `focused`
 * prop:
 *  - focused:   highlight border, raised surface, bright title
 *  - unfocused: dim border, flat panel background, dim title
 *
 * Each row carries two independent states of its own, decided by the parent via
 * the `selectedPaths` and `cursorPath` props, the same two channels the desktop
 * explorers use:
 *  - the selection (bg): a selected row is painted on the raised hover surface,
 *    brighter than either panel surface, so the selection reads as a raised band
 *    across the whole row, focused or not.
 *  - the cursor (fg): the row the keyboard is on paints its name and indicator
 *    in the accent tone, a foreground channel of its own, so the cursor reads
 *    differently from a selection even when both land on the same row.
 *
 * The two channels are orthogonal: a row can be selected without being the
 * cursor, the cursor without being selected, or both at once, and each is
 * decided by the parent independently.
 *
 * Like `Button`, the panel only renders state; the parent owns focus and
 * decides what a mouse interaction means. The panel reports any mouse
 * interaction — press, release, or wheel — via `onSelect`, and reports a click
 * on a row, with the pointer's modifier, via `onRowClick`: a plain click
 * selects the row, a shift+click extends the selection, and a ctrl+click
 * toggles the row's membership in it.
 *
 * The panel is fully presentational: it is handed the entries, the set of open
 * directories, the selected paths, and the callbacks, and it renders exactly
 * what it is given. All tree state — which directories are open, what a
 * directory contains, which rows are selected — lives in the stores, so the
 * panel never owns or mutates it.
 */
import { useEffect, useRef, useState } from "react";
import { parseColor, type MouseEvent, type OptimizedBuffer, type RGBA, type ScrollBoxRenderable } from "@opentui/core";
import { iconSourceForDirectory, iconSourceForFile } from "../../utils/icons";
import { useRepaintToken } from "../../utils/repaint";
import type { TreeEntry } from "../../utils/fs-tree";
import { palette } from "../../theme";
import { isOnThumb, partColor, thumbSpan, type ScrollBarPart } from "./scroll-bar";

export interface FileTreePanelProps {
  /** The rows to list, top to bottom. */
  entries: TreeEntry[];
  /**
   * The directories currently open, as absolute paths. A row is listed only while
   * every one of its ancestor directories is open, so collapsing a folder hides
   * its whole subtree.
   */
  openPaths: ReadonlySet<string>;
  /**
   * The absolute paths of the selected rows. A row whose path is in the set is
   * painted on the raised hover surface, the selection's own highlight.
   */
  selectedPaths: ReadonlySet<string>;
  /**
   * The absolute path of the row the cursor is on, or null when there is no
   * cursor. The cursor's row paints its name and indicator in the accent tone,
   * the cursor's own foreground channel, independent of the selection.
   */
  cursorPath: string | null;
  /**
   * Fixed width of the sidebar. A file tree should have a predictable width
   * rather than scaling away on large terminals; a row that does not fit is
   * reached by scrolling sideways.
   */
  width: number;
  /**
   * Whether this panel currently holds focus. A focused panel is drawn with a
   * highlight border and a raised surface; an unfocused one gets a dim border
   * and a flat panel background.
   */
  focused: boolean;
  /** Open or close a directory. The parent decides what that means. */
  onToggle: (path: string) => void;
  /** Open a file. The parent decides what that means. */
  onOpen: (path: string) => void;
  /**
   * A row was clicked, with the pointer's modifier state: the row's path, and
   * the modifier keys the click was made with. A plain click selects the row,
   * a shift+click extends the selection from the anchor, and a ctrl+click
   * toggles the row's membership in the selection. The parent decides what
   * that means.
   */
  onRowClick: (path: string, modifiers: { shift: boolean; ctrl: boolean }) => void;
  /**
   * A row was right-clicked: the row's path, and the pointer's position at the
   * moment of the click. The parent decides what that means — the convention is to
   * select the row if it is not already selected, then open the context menu over
   * the selection, anchored at the pointer.
   */
  onRowContextMenu: (path: string, x: number, y: number) => void;
  /** Called when the panel is clicked. The parent decides what that means. */
  onSelect: () => void;
}

/**
 * The icon cell area. Terminal cells are roughly twice as tall as they are
 * wide, so a 2x1 cell region is square in pixels — the right shape for the
 * square Seti glyphs, at the standard ~16px icon size.
 */
const ICON_WIDTH = 2;
const ICON_HEIGHT = 1;

/**
 * The open/close indicator column. A fixed one-cell gutter keeps every folder's
 * icon aligned; file rows show a blank gutter in its place.
 */
const INDICATOR_WIDTH = 1;

/**
 * The window (in milliseconds) within which two clicks on the same folder count
 * as a double-click. OpenTUI exposes no click count on its mouse events, so the
 * panel measures the gap between clicks itself.
 */
const DOUBLE_CLICK_MS = 400;

/**
 * One tree row: the open/close indicator, the entry's icon beside its name,
 * indented by the entry's nesting level.
 *
 * The icon is composited onto the row's own surface so the glyph blends
 * into it whether the row is selected or not — otherwise a selected row's
 * icons would sit on a square of the unselected (darker) panel color.
 */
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
  // Subscribe to the repaint token so this row re-renders after a settled resize.
  // The token is folded into the icon cache key, so the recomputation below misses
  // the memo and produces a fresh PNG reference — which is what makes the
  // `<image>` below reconfigure and repaint. Nothing unmounts, so the panel state
  // (open folders, scroll, focus) survives.
  useRepaintToken();

  // The row's two visual channels, each decided by the parent independently.
  //
  // The surface (bg) is the selection's channel: a selected row is the raised
  // hover surface, brighter than either panel surface; an unselected one is flat,
  // the panel's own surface, focused or not.
  const surface = selected ? palette.surfaceHover : background;

  // The name and indicator (fg) are the cursor's channel: the row the keyboard
  // is on paints its text in the accent tone, a foreground channel of its own,
  // so the cursor reads differently from a selection even when both land on the
  // same row. An ignored entry loses its muted tone to the cursor — the cursor
  // is the stronger signal, the row the keyboard is on.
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
        // Left to itself, a text is never measured wider than the visible area.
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

/** The part of a bar the pointer is on, "track" for the bare track, or null. */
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

/**
 * Redraw a horizontal track at half height, so it looks as thin as the vertical one.
 * The outer half of its first and last cell stays empty, which sets it off from the
 * arrows without moving it away from where the scrollbox takes clicks.
 */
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
      // A drag keeps its hold on the thumb wherever the pointer goes.
      if (draggingRef.current !== null) next[axis] = draggingRef.current === axis ? "thumb" : null;
      else if (event.type !== "out" && part !== "track") next[axis] = part;
    }
    setBarHover((hover) => (hover.x === next.x && hover.y === next.y ? hover : next));
  };

  // What the scrollbox cannot draw itself: a slim horizontal bar, and a color of its
  // own for the hovered arrow.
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
      // Only the row matters here, so the sideways position stays where it was.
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
      {/* The scrollbox paints its bars after its own hooks, so they are touched up
          from a later sibling, kept on the border corner where it covers no row. */}
      <box position="absolute" left={-1} top={-1} width={1} height={1} renderAfter={paintBars} />
    </box>
  );
}