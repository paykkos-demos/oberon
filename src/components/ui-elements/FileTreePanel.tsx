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
 * editor. Names render in the primary text color, except entries the repo's
 * ignore rules match (`.gitignore` and friends), which are dimmed to the
 * muted tone, VSCode-style.
 *
 * The panel has two visual states, decided by the parent via the `focused`
 * prop:
 *  - focused:   highlight border, raised surface, bright title
 *  - unfocused: dim border, flat panel background, dim title
 *
 * Like `Button`, the panel only renders state; the parent owns focus and
 * decides what a mouse interaction means. The panel reports any mouse
 * interaction — press, release, or wheel — via `onSelect`.
 *
 * The panel is fully presentational: it is handed the entries, the set of open
 * directories, and the callbacks, and it renders exactly what it is given. All
 * tree state — which directories are open, what a directory contains — lives in
 * the store (`src/utils/fs-tree.ts`), so the panel never owns or mutates it.
 */
import { useRef } from "react";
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
 * The icon is composited onto the panel's own background so the glyph blends
 * into the panel whether it is focused or not — otherwise a focused panel's
 * icons would sit on a square of the unfocused (darker) panel color.
 */
function TreeRow({
  entry,
  background,
  open,
  onToggle,
  onOpen,
  onSelect,
}: {
  entry: TreeEntry;
  background: string;
  open: boolean;
  onToggle: (path: string) => void;
  onOpen: (path: string) => void;
  onSelect: () => void;
}) {
  // Subscribe to the repaint token so this row re-renders after a settled resize.
  // The token is folded into the icon cache key, so the recomputation below misses
  // the memo and produces a fresh PNG reference — which is what makes the
  // `<image>` below reconfigure and repaint. Nothing unmounts, so the panel state
  // (open folders, scroll, focus) survives.
  useRepaintToken();

  const source = entry.isDirectory
    ? iconSourceForDirectory(32, background)
    : iconSourceForFile(entry.path, 32, background);

  // OpenTUI has no native double-click, so the row measures the gap between its
  // own clicks. A click that lands inside the window of the previous one is the
  // second half of a pair, and the pair's meaning depends on the row's kind: a
  // double-click on a folder toggles it, a double-click on a file opens it. The
  // pair is consumed on completion, so a further rapid click has to begin a new
  // pair rather than firing a second action.
  const lastClick = useRef(0);
  const handleClick = () => {
    const now = Date.now();
    if (now - lastClick.current < DOUBLE_CLICK_MS) {
      if (entry.isDirectory) {
        onToggle(entry.path);
      } else {
        onOpen(entry.path);
      }
      lastClick.current = 0;
    } else {
      lastClick.current = now;
    }
  };

  return (
    <box
      flexDirection="row"
      paddingLeft={entry.depth * 2}
      gap={1}
      onMouseUp={handleClick}
    >
      {/*
        The indicator is its own single-click target: one click on it toggles the
        folder, without needing the second click of a pair. The event is stopped
        here so it never reaches the row's double-click timer above — a click on
        the indicator is a whole action, not the first half of a pair. Stopping
        the event also keeps it from bubbling to the panel's focus handler, so the
        indicator reports the selection itself before halting propagation.
      */}
      <text
        fg={palette.text}
        width={INDICATOR_WIDTH}
        flexShrink={0}
        onMouseUp={(e) => {
          onSelect();
          onToggle(entry.path);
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
        The name takes the muted tone when the entry is matched by the repo's
        ignore rules, the one dimmest foreground in the palette — the same
        de-emphasis VSCode gives gitignored entries. The indicator keeps the
        primary tone: it is a control, not entry text.
      */}
      <text
        fg={entry.ignored ? palette.muted : palette.text}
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
 * directories, and the callbacks, and it renders exactly what it is given. All
 * tree state — which directories are open, what a directory contains — lives in
 * the store (`src/utils/fs-tree.ts`), so the panel never owns or mutates it.
 */
export function FileTreePanel({
  entries,
  openPaths,
  width,
  focused,
  onToggle,
  onOpen,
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
            open={openPaths.has(entry.path)}
            onToggle={onToggle}
            onOpen={onOpen}
            onSelect={onSelect}
          />
        ))}
      </scrollbox>
    </box>
  );
}