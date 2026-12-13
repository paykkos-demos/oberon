/**
 * The "code tree" view: two panels arranged horizontally — a file tree on the
 * left and a code editor on the right.
 *
 * Both panels are indicators only: they show the shape of a real editor (a
 * titled, bordered pane with representative placeholder content) but are not
 * functional. The layout is a flex row, so the two panes split the terminal
 * width; the tree is given a smaller share than the editor.
 *
 * The view owns the focus state: exactly one panel is focused at a time, and
 * clicking a panel gives it focus. Each panel reports a click via its
 * `onSelect` callback, and the view decides which panel that selects.
 */
import { useState } from "react";
import { CodeEditorPanel } from "../ui-elements/CodeEditorPanel";
import { FileTreePanel, type TreeEntry } from "../ui-elements/FileTreePanel";
import { palette } from "../../theme";

/**
 * The tree's contents: a static snapshot of the project's real shape — the
 * representative root files and the full `src/` tree — so the panel shows
 * actual files rather than an empty placeholder. The panel is an indicator,
 * not a functional file browser, so the list is kept static for now.
 */
const TREE_ENTRIES: TreeEntry[] = [
  { name: ".git", path: ".git", isDirectory: true, depth: 0 },
  { name: ".gitignore", path: ".gitignore", isDirectory: false, depth: 0 },
  { name: "package.json", path: "package.json", isDirectory: false, depth: 0 },
  { name: "README.md", path: "README.md", isDirectory: false, depth: 0 },
  { name: "tsconfig.json", path: "tsconfig.json", isDirectory: false, depth: 0 },
  { name: "src", path: "src", isDirectory: true, depth: 0 },
  { name: "App.tsx", path: "src/App.tsx", isDirectory: false, depth: 1 },
  { name: "components", path: "src/components", isDirectory: true, depth: 1 },
  {
    name: "ui-elements",
    path: "src/components/ui-elements",
    isDirectory: true,
    depth: 2,
  },
  {
    name: "Button.tsx",
    path: "src/components/ui-elements/Button.tsx",
    isDirectory: false,
    depth: 3,
  },
  {
    name: "CodeEditorPanel.tsx",
    path: "src/components/ui-elements/CodeEditorPanel.tsx",
    isDirectory: false,
    depth: 3,
  },
  {
    name: "FileTreePanel.tsx",
    path: "src/components/ui-elements/FileTreePanel.tsx",
    isDirectory: false,
    depth: 3,
  },
  { name: "views", path: "src/components/views", isDirectory: true, depth: 2 },
  {
    name: "CodeTreeView.tsx",
    path: "src/components/views/CodeTreeView.tsx",
    isDirectory: false,
    depth: 3,
  },
  {
    name: "WelcomeView.tsx",
    path: "src/components/views/WelcomeView.tsx",
    isDirectory: false,
    depth: 3,
  },
  { name: "index.tsx", path: "src/index.tsx", isDirectory: false, depth: 1 },
  { name: "theme.ts", path: "src/theme.ts", isDirectory: false, depth: 1 },
  { name: "utils", path: "src/utils", isDirectory: true, depth: 1 },
  { name: "icons", path: "src/utils/icons", isDirectory: true, depth: 2 },
  {
    name: "index.ts",
    path: "src/utils/icons/index.ts",
    isDirectory: false,
    depth: 3,
  },
  {
    name: "mapper.ts",
    path: "src/utils/icons/mapper.ts",
    isDirectory: false,
    depth: 3,
  },
  {
    name: "rasterize.ts",
    path: "src/utils/icons/rasterize.ts",
    isDirectory: false,
    depth: 3,
  },
];

/**
 * Fixed width of the file-tree panel. A sidebar should have a predictable width
 * rather than scaling away on large terminals; this fits the longest sample name
 * (plus its icon and indent) without truncation.
 */
const TREE_PANEL_WIDTH = 32;

/**
 * The language the editor sample is written in. It selects the tree-sitter grammar
 * the `<code>` element parses the buffer with.
 */
const SAMPLE_FILETYPE = "typescript";

/**
 * The editor's static sample: a small TypeScript module owned by the view and
 * passed down as a prop, the same way the tree's entries are. It is a stand-in
 * for a real file — the panel is an indicator, not a functional editor — but it
 * exercises the full token set (keywords, strings, numbers, comments, types,
 * calls, members) so the highlighting has something representative to show.
 */
const SAMPLE_CODE = `import { rgba, type Rgb } from "./color";

/** A token, in the sense of a lexical unit of a syntax. */
interface Token {
  readonly kind: "keyword" | "string" | "number" | "punctuation";
  readonly value: string;
}

const KEYWORDS = new Set(["const", "let", "return", "if", "else"]);

export function tokenize(source: string): Token[] {
  const tokens: Token[] = [];

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];

    if (char === "\\"") {
      tokens.push({ kind: "string", value: char });
      continue;
    }

    if (/\\d/.test(char)) {
      tokens.push({ kind: "number", value: char });
      continue;
    }

    if (KEYWORDS.has(char)) {
      tokens.push({ kind: "keyword", value: char });
    }
  }

  return tokens;
}

// A quick demo of the palette the tokenizer paints with.
export const preview = {
  keyword: "#bb9af7",
  string: "#9ece6a",
  number: "#f78c6c",
};
`;

/** Which panel currently holds focus. */
type PanelId = "tree" | "editor";

/**
 * Composes the two panel elements side by side: the file tree on the left with
 * a fixed width, the code editor on the right taking the remaining space.
 *
 * The view owns the focus state and passes it down to each panel. Clicking a
 * panel gives it focus; the previously focused panel loses it.
 */
export function CodeTreeView() {
  const [focused, setFocused] = useState<PanelId>("tree");

  return (
    <box
      width="100%"
      height="100%"
      flexDirection="row"
      gap={1}
      backgroundColor={palette.background}
    >
      {/* Left: file tree indicator */}
      <FileTreePanel
        entries={TREE_ENTRIES}
        width={TREE_PANEL_WIDTH}
        focused={focused === "tree"}
        onSelect={() => setFocused("tree")}
      />

      {/* Right: code editor indicator */}
      <CodeEditorPanel
        focused={focused === "editor"}
        content={SAMPLE_CODE}
        filetype={SAMPLE_FILETYPE}
        onSelect={() => setFocused("editor")}
      />
    </box>
  );
}