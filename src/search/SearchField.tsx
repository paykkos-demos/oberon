import { useState, type ReactNode } from "react";
import { textPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";

/** With less space than this, the buttons move below the field. */
const MIN_WIDTH = 12;

interface SearchFieldProps {
  label: string;
  value: string;
  /** Whether the field gets the keys. */
  focused: boolean;
  onInput: (value: string) => void;
  onActivate: () => void;
  /** Buttons on the right of the field. */
  children?: ReactNode;
}

/** A text field with a label above it. It has no frame, only a dark background. */
export function SearchField({ label, value, focused, onInput, onActivate, children }: SearchFieldProps) {
  const [hovered, setHovered] = useState(false);
  const background = hovered && !focused ? palette.surfaceHover : palette.field;
  const color = focused || hovered ? palette.text : palette.textDim;

  return (
    // The tooltips of the buttons reach over what is below.
    <box flexDirection="column" flexShrink={0} zIndex={children ? 2 : 0}>
      <text fg={focused ? palette.text : palette.textDim} wrapMode="none" selectable={false}>
        {label}
      </text>
      {/* Beside the buttons, the field takes all space. Only buttons below it are centered. */}
      <box flexDirection="row" flexWrap="wrap" justifyContent="center">
        <box
          ref={textPointer}
          flexGrow={1}
          flexShrink={1}
          flexBasis={MIN_WIDTH}
          minWidth={MIN_WIDTH}
          height={1}
          paddingX={1}
          backgroundColor={background}
          onMouseOver={() => setHovered(true)}
          onMouseOut={() => setHovered(false)}
          onMouseDown={onActivate}
        >
          <input
            value={value}
            focused={focused}
            onInput={onInput}
            textColor={color}
            focusedTextColor={color}
            backgroundColor={background}
            focusedBackgroundColor={background}
          />
        </box>
        {children && (
          <box flexDirection="row" flexShrink={0}>
            {children}
          </box>
        )}
      </box>
    </box>
  );
}
