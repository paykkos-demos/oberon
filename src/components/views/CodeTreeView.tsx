/**
 * The "code tree" view: two panels arranged horizontally — a file tree on the
 * left and a code editor on the right.
 *
 * Both panels are indicators only: they show the shape of a real editor (a
 * titled, bordered pane with representative placeholder content) but are not
 * functional. The layout is a flex row, so the two panes split the terminal
 * width; the tree is given a smaller share than the editor.
 *
 * Each tree row pairs a Seti file icon (the icon set VSCode's Seti theme uses,
 * rasterized to PNG by `src/utils/icons`) with the file name. The icon is painted
 * with OpenTUI's image pipeline; `protocol="auto"` lets the renderer pick the
 * best protocol the terminal supports (sixel where available, falling back to
 * block characters elsewhere).
 */
import { iconSourceForDirectory, iconSourceForFile } from "../../utils/icons";
import { palette } from "../../theme";

/** One row of the sample file tree. */
type TreeEntry = {
  /** Name shown in the tree, e.g. "package.json". */
  name: string;
  /** Path the icon is resolved from. */
  path: string;
  isDirectory: boolean;
  /** Nesting level; drives the leading indent. */
  depth: number;
};

/**
 * The tree's contents: a hand-picked sample of a project's real shape, so the
 * panel shows representative files (package.json, tsconfig.json, README.md,
 * …) rather than an empty placeholder.
 */
const TREE_ENTRIES: TreeEntry[] = [
  { name: ".gitignore", path: ".gitignore", isDirectory: false, depth: 0 },
  { name: "package.json", path: "package.json", isDirectory: false, depth: 0 },
  { name: "README.md", path: "README.md", isDirectory: false, depth: 0 },
  { name: "tsconfig.json", path: "tsconfig.json", isDirectory: false, depth: 0 },
  { name: "src", path: "src", isDirectory: true, depth: 0 },
  { name: "index.ts", path: "src/index.ts", isDirectory: false, depth: 1 },
  { name: "App.tsx", path: "src/App.tsx", isDirectory: false, depth: 1 },
  { name: "icons.ts", path: "src/icons.ts", isDirectory: false, depth: 1 },
  { name: "components", path: "src/components", isDirectory: true, depth: 1 },
  {
    name: "Button.tsx",
    path: "src/components/Button.tsx",
    isDirectory: false,
    depth: 2,
  },
  {
    name: "WelcomeView.tsx",
    path: "src/components/WelcomeView.tsx",
    isDirectory: false,
    depth: 2,
  },
  {
    name: "CodeTreeView.tsx",
    path: "src/components/CodeTreeView.tsx",
    isDirectory: false,
    depth: 2,
  },
];

/**
 * The icon cell area. Terminal cells are roughly twice as tall as they are
 * wide, so a 2x1 cell region is square in pixels — the right shape for the
 * square Seti glyphs, at the standard ~16px icon size.
 */
const ICON_WIDTH = 2;
const ICON_HEIGHT = 1;

/**
 * Fixed width of the file-tree panel. A sidebar should have a predictable width
 * rather than scaling away on large terminals; this fits the longest sample name
 * (plus its icon and indent) without truncation.
 */
const TREE_PANEL_WIDTH = 32;

/**
 * One tree row: the file's icon beside its name, indented by the entry's
 * nesting level.
 */
function TreeRow({ entry }: { entry: TreeEntry }) {
  const source = entry.isDirectory
    ? iconSourceForDirectory(32)
    : iconSourceForFile(entry.path, 32);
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

export function CodeTreeView() {
  return (
    <box
      width="100%"
      height="100%"
      flexDirection="row"
      gap={1}
      backgroundColor={palette.background}
    >
      {/* Left: file tree indicator */}
      <box
        border
        borderStyle="rounded"
        borderColor={palette.muted}
        title=" file tree "
        titleColor={palette.muted}
        titleAlignment="center"
        backgroundColor={palette.panel}
        flexDirection="column"
        paddingX={1}
        paddingY={0}
        flexShrink={0}
        width={TREE_PANEL_WIDTH}
      >
        {TREE_ENTRIES.map((entry) => (
          <TreeRow key={entry.path} entry={entry} />
        ))}
      </box>

      {/* Right: code editor indicator */}
      <box
        border
        borderStyle="rounded"
        borderColor={palette.accent}
        title=" code editor "
        titleColor={palette.accent}
        titleAlignment="center"
        backgroundColor={palette.panel}
        flexDirection="column"
        paddingX={1}
        paddingY={0}
        flexGrow={1}
      >
        <text fg={palette.muted}>// select a file to start editing</text>
        <text fg={palette.muted}>// </text>
      </box>
    </box>
  );
}