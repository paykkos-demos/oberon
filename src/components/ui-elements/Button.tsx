import { useState } from "react";

export interface ButtonProps {
  /** Text shown inside the button. */
  label: string;
  /** Called when the button is activated (click or Enter/Space via the parent). */
  onActivate: () => void;
  /**
   * Whether this button currently holds keyboard focus. The parent decides focus
   * (OpenTUI's `useKeyboard` is global, so the parent routes Enter/Space here via
   * onActivate). A focused button is drawn with an accent border; a hovered one
   * gets a raised background.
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
 *  - idle:     muted border, flat dark background
 *  - focused:  accent border, slightly raised background
 *  - hovered:  accent border, brightest raised background (always visible on hover)
 */
export function Button({ label, onActivate, focused = false }: ButtonProps) {
  const [hovered, setHovered] = useState(false);

  const borderColor = focused ? "#ff9e64" : "#3b4261";
  const backgroundColor = hovered
    ? "#2a2f45"
    : focused
      ? "#1f2335"
      : "#16161e";
  const fg = focused || hovered ? "#c0caf5" : "#a9b1d6";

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