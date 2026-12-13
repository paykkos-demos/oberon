/**
 * The code-editor panel element: a titled, bordered pane that shows a syntax-
 * highlighted source buffer.
 *
 * The panel is an indicator only — it renders the content it is given, but is
 * not a functional editor. It grows to fill the space its parent gives it, so
 * the parent decides how much width it gets.
 *
 * Highlighting is done by OpenTUI's `<code>` element, which parses the content
 * with a tree-sitter client and paints each token through a `SyntaxStyle`. The
 * style is built once per renderer (it is a native resource owned by the
 * renderer's scene) and released when the panel unmounts, so its lifetime never
 * outlives the buffer that reads from it.
 *
 * The panel has two visual states, decided by the parent via the `focused`
 * prop:
 *  - focused:   highlight border, raised surface, bright title
 *  - unfocused: dim border, flat panel background, dim title
 *
 * Like `Button`, the panel only renders state; the parent owns focus and
 * decides what a click means. The panel reports a click via `onSelect`.
 */
import { useEffect, useMemo } from "react";
import { useRenderer } from "@opentui/react";
import { SyntaxStyle } from "@opentui/core";
import { syntaxStyles } from "../../syntax";
import { palette } from "../../theme";

export interface CodeEditorPanelProps {
  /**
   * Whether this panel currently holds focus. A focused panel is drawn with a
   * highlight border and a raised surface; an unfocused one gets a dim border
   * and a flat panel background.
   */
  focused: boolean;
  /**
   * The source text to display, and the language it is written in. The parent
   * owns the content; the panel only paints it.
   */
  content: string;
  /**
   * The language the content is written in, e.g. "typescript". It selects the
   * tree-sitter grammar the `<code>` element parses the buffer with.
   */
  filetype: string;
  /** Called when the panel is clicked. The parent decides what that means. */
  onSelect: () => void;
}

/**
 * The code-editor panel: a bordered, titled pane showing a syntax-highlighted
 * buffer.
 */
export function CodeEditorPanel({ focused, content, filetype, onSelect }: CodeEditorPanelProps) {
  const renderer = useRenderer();

  // The syntax style is a native resource owned by the renderer's scene, so it is
  // built once per renderer rather than per render. It is released when the panel
  // unmounts — after the `<code>` buffer that reads from it has been torn down.
  const syntaxStyle = useMemo(
    () => SyntaxStyle.fromStyles(syntaxStyles, renderer.nativeScene),
    [renderer],
  );

  useEffect(() => {
    return () => {
      syntaxStyle.destroy();
    };
  }, [syntaxStyle]);

  const borderColor = focused ? palette.highlight : palette.borderDim;
  const titleColor = focused ? palette.text : palette.textDim;
  const backgroundColor = focused ? palette.surfaceFocus : palette.panel;

  return (
    <box
      border
      borderStyle="rounded"
      borderColor={borderColor}
      title=" code editor "
      titleColor={titleColor}
      titleAlignment="center"
      backgroundColor={backgroundColor}
      flexDirection="column"
      paddingX={1}
      paddingY={0}
      flexGrow={1}
      onMouseUp={onSelect}
    >
      <code
        content={content}
        filetype={filetype}
        syntaxStyle={syntaxStyle}
        flexShrink={1}
        minHeight={0}
      />
    </box>
  );
}