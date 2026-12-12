import { useState } from "react";
import { palette } from "../../theme";

export interface ButtonProps {
  /** Text shown inside the button. */
  label: string;
  /** Called when the button is activated (click or Enter/Space via the parent). */
  onActivate: () => void;
  /**
   * Whether this button currently holds keyboard focus. The parent decides focus
   * (OpenTUI's `useKeyboard` is global, so the parent routes Enter/Space here via
   * onActivate). A focused button is drawn with a highlight border; a hovered one
   * gets a raised surface.
   */
  focused?: boolean;
}

/**
 * A mouse-activatable button.
 *
 * OpenTUI dispatches mouse events to the renderable under the pointer and bubbles
 * them up the tree, so `onMouseOver`/`onMouseOut` on this box give us hover state
 * and `onMouseUp` gives us a click. Keyboard activation is the parent's job (it
 * owns the global key handler and decides which button is focused), so this
 * component only renders state and reacts to clicks.
 *
 * The three visual states are deliberately distinct:
 *  - idle:     dim border, flat panel background, dim label
 *  - focused:  highlight border, raised surface, bright label
 *  - hovered:  dim border, brightest raised surface, bright label
 */
export function Button({ label, onActivate, focused = false }: ButtonProps) {
  const [hovered, setHovered] = useState(false);

  const borderColor = focused ? palette.highlight : palette.borderDim;
  const backgroundColor = hovered
    ? palette.surfaceHover
    : focused
      ? palette.surfaceFocus
      : palette.panel;
  const fg = focused || hovered ? palette.text : palette.textDim;

  return (
    <box
      border
      borderStyle="rounded"
      borderColor={borderColor}
      backgroundColor={backgroundColor}
      paddingX={3}
      paddingY={0}
      minHeight={3}
      justifyContent="center"
      alignItems="center"
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      onMouseUp={onActivate}
    >
      <text fg={fg} textAlign="center">
        {label}
      </text>
    </box>
  );
}