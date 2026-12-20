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
import { useEffect, useRef } from "react";
import type { MouseEvent, ScrollBoxRenderable } from "@opentui/core";
import { iconSourceForDirectory, iconSourceForFile } from "../../utils/icons";
import { useRepaintToken } from "../../utils/repaint";
import type { TreeEntry } from "../../utils/fs-tree";
import { palette } from "../../theme";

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
   * rather than scaling away on large terminals; the caller picks it so the
   * panel's content (the longest name plus its icon and indent) fits.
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

  // OpenTUI has no native double-click, so the row measures the gap between its
  // own clicks. A click that lands inside the window of the previous one is the
  // second half of a pair, and the pair's meaning depends on the row's kind: a
  // double-click on a folder toggles it, a double-click on a file opens it. The
  // pair is consumed on completion, so a further rapid click has to begin a new
  // pair rather than firing a second action.
  //
  // Every click also reports the selection, plain, extended, or toggled: the
  // first click of a pair acts on the row on its way to the pair's action,
  // and the second click reports it again on top of firing that action.
  const lastClick = useRef(0);
  const handleClick = (event: MouseEvent) => {
    // A right-click is a gesture for the context menu, not for the row's own
    // actions: it never toggles a folder or opens a file, and it never joins the
    // double-click timer. The row simply reports the gesture, with the pointer's
    // position, and the parent decides what it means.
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
      {/*
        The indicator is its own single-click target: one click on it toggles the
        folder, without needing the second click of a pair, and reports the
        selection on the way, the same as a click on the rest of the row. The
        event is stopped here so it never reaches the row's double-click timer
        above — a click on the indicator is a whole action, not the first half
        of a pair. Stopping the event also keeps it from bubbling to the
        panel's focus handler, so the indicator reports the selection itself
        before halting propagation.
      */}
      <text
        fg={indicatorColor}
        width={INDICATOR_WIDTH}
        flexShrink={0}
        onMouseUp={(e) => {
          // The indicator is its own single-click target, and it stops propagation,
          // so a right-click here is a whole gesture on its own: it reports the
          // context-menu gesture directly, and the event never reaches the row's
          // handler. A left-click keeps its existing meaning — select, then toggle.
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
      {/*
        The name's foreground is the cursor's channel: the row the keyboard is on
        paints in the accent tone, a foreground of its own, so the cursor reads
        differently from a selection even when both land on the same row. An
        ignored entry loses its muted tone to the cursor — the cursor is the
        stronger signal, the row the keyboard is on.
      */}
      <text
        fg={nameColor}
        flexGrow={1}
        wrapMode="none"
        truncate
      >
        {entry.name}
      </text>
    </box>
  );
}

/**
 * The file-tree panel: a bordered, titled pane listing the given entries.
 *
 * The panel is fully presentational. It is handed the entries, the set of open
 * directories, the selected paths, the cursor, and the callbacks, and it renders
 * exactly what it is given. All tree state — which directories are open, what
 * each directory contains, which rows are selected, which row the cursor is on —
 * lives in the stores, so the panel never owns or mutates it.
 *
 * The one thing the panel owns is the scroll position: when the cursor moves to a
 * row that is out of view — a keypress, a jump, or a mouse click — the panel
 * scrolls the cursor's row into view, so the row the keyboard is on is never
 * hidden above or below the fold.
 */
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

  // The scrollbar's three tones, decided by focus, mirroring the editor panel's
  // focus-aware palette: the track is always the muted "empty rail" the thumb
  // slides along; the thumb takes the accent when focused and collapses to the
  // muted tone when unfocused; the arrows keep a bright tone of their own in both
  // states, so the controls never disappear into the rail.
  const trackColor = palette.muted;
  const thumbColor = focused ? palette.accent : palette.muted;
  const arrowColor = focused ? palette.accent : palette.textDim;

  // The scroll position lives here, on the panel, the one piece of state the
  // panel owns: the cursor is decided by the parent, but keeping the cursor's row
  // in view is the panel's job, the same way the editor panel keeps the caret's
  // line in view.
  const scrollRef = useRef<ScrollBoxRenderable | null>(null);

  // When the cursor moves, scroll its row into view. The effect runs after the
  // rows have re-rendered with the new cursor, so the row the cursor names is
  // already on screen (or in the scrollbox's content) by the time this runs, and
  // "nearest" moves it the least — a row already in view is left alone, so moving
  // the cursor within the visible rows never jitters the scroll.
  useEffect(() => {
    if (cursorPath !== null) {
      scrollRef.current?.scrollChildIntoView(cursorPath, { align: "nearest" });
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
        scrollY
        flexGrow={1}
        verticalScrollbarOptions={{
          showArrows: true,
          arrowOptions: { foregroundColor: arrowColor },
          trackOptions: {
            backgroundColor: trackColor,
            foregroundColor: thumbColor,
          },
        }}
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
    </box>
  );
}