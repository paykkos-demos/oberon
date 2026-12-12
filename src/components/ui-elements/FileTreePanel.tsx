/**
 * The file-tree panel element: a titled, bordered pane that lists entries as
 * icon + name rows.
 *
 * Each row pairs a Seti file icon (the icon set VSCode's Seti theme uses,
 * rasterized to PNG by `src/utils/icons`) with the file name. The icon is
 * painted with OpenTUI's image pipeline; `protocol="auto"` lets the renderer
 * pick the best protocol the terminal supports (sixel where available, falling
 * back to block characters elsewhere).
 *
 * The panel has two visual states, decided by the parent via the `focused`
 * prop:
 *  - focused:   highlight border, raised surface, bright title
 *  - unfocused: dim border, flat panel background, dim title
 *
 * Like `Button`, the panel only renders state; the parent owns focus and
 * decides what a click means. The panel reports a click via `onSelect`.
 */
import { iconSourceForDirectory, iconSourceForFile } from "../../utils/icons";
import { palette } from "../../theme";

/** One row of the file tree. */
export interface TreeEntry {
  /** Name shown in the tree, e.g. "package.json". */
  name: string;
  /** Path the icon is resolved from. */
  path: string;
  isDirectory: boolean;
  /** Nesting level; drives the leading indent. */
  depth: number;
}

export interface FileTreePanelProps {
  /** The rows to list, top to bottom. */
  entries: TreeEntry[];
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
 * One tree row: the file's icon beside its name, indented by the entry's
 * nesting level.
 *
 * The icon is composited onto the panel's own background so the glyph blends
 * into the panel whether it is focused or not — otherwise a focused panel's
 * icons would sit on a square of the unfocused (darker) panel color.
 */
function TreeRow({ entry, background }: { entry: TreeEntry; background: string }) {
  const source = entry.isDirectory
    ? iconSourceForDirectory(32, background)
    : iconSourceForFile(entry.path, 32, background);
  return (
    <box
      flexDirection="row"
      paddingLeft={entry.depth * 2}
      gap={1}
    >
      <image
        source={source}
        protocol="auto"
        fit="fit"
        width={ICON_WIDTH}
        height={ICON_HEIGHT}
        flexShrink={0}
      />
      <text
        fg={entry.isDirectory ? palette.muted : palette.text}
        flexGrow={1}
        wrapMode="none"
        truncate
      >
        {entry.isDirectory ? `${entry.name}/` : entry.name}
      </text>
    </box>
  );
}

/**
 * The file-tree panel: a bordered, titled pane listing the given entries.
 */
export function FileTreePanel({
  entries,
  width,
  focused,
  onSelect,
}: FileTreePanelProps) {
  const borderColor = focused ? palette.highlight : palette.borderDim;
  const titleColor = focused ? palette.text : palette.textDim;
  const backgroundColor = focused ? palette.surfaceFocus : palette.panel;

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
      onMouseUp={onSelect}
    >
      {entries.map((entry) => (
        <TreeRow key={entry.path} entry={entry} background={backgroundColor} />
      ))}
    </box>
  );
}