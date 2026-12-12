/**
 * The code-editor panel element: a titled, bordered pane standing in for the
 * editor surface.
 *
 * Like the rest of the app it is an indicator only — it shows the shape of a
 * real editor (placeholder content) but is not functional. It grows to fill
 * the space its parent gives it, so the parent decides how much width it
 * gets.
 *
 * The panel has two visual states, decided by the parent via the `focused`
 * prop:
 *  - focused:   highlight border, raised surface, bright title
 *  - unfocused: dim border, flat panel background, dim title
 *
 * Like `Button`, the panel only renders state; the parent owns focus and
 * decides what a click means. The panel reports a click via `onSelect`.
 */
import { palette } from "../../theme";

export interface CodeEditorPanelProps {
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
 * The code-editor panel: a bordered, titled pane with placeholder content.
 */
export function CodeEditorPanel({ focused, onSelect }: CodeEditorPanelProps) {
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
      <text fg={palette.muted}>// select a file to start editing</text>
      <text fg={palette.muted}>// </text>
    </box>
  );
}