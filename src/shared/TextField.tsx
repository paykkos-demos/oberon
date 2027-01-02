import { useEffect, useRef, useState, type ReactNode } from "react";
import { textPointer } from "./mouse-pointer";
import { palette } from "./theme";
import type { EditCarets, HistoryStep, RestoredText } from "./undo-history";
import { useEditHistory } from "./use-edit-history";
import type { HistoryInput } from "./HistoryInput";
import "./HistoryInput";

/** With less space than this, the buttons move below the field. */
const MIN_WIDTH = 12;

export interface TextFieldProps {
  /** The id of the text element. */
  id: string;
  /** What `restored` calls the field. */
  name: string;
  label: string;
  value: string;
  /** Whether the field gets the keys. */
  focused: boolean;
  restored: RestoredText | null;
  onEdit: (value: string, carets: EditCarets) => void;
  onHistoryStep: (step: HistoryStep) => void;
  onRestored: () => void;
  onActivate?: () => void;
  /** How many characters to select at the start when the field appears. */
  initialSelection?: number;
  /** Buttons on the right of the field. */
  children?: ReactNode;
}

/** A text field with a label above it. It has no frame, only a dark background. */
export function TextField(props: TextFieldProps) {
  const { id, name, label, value, focused, onActivate, children } = props;
  const inputRef = useRef<HistoryInput | null>(null);
  const nameRef = useRef<string | null>(name);
  useEditHistory({
    textareaRef: inputRef,
    loadedPathRef: nameRef,
    isEmpty: false,
    content: value,
    restored: props.restored,
    onContent: props.onEdit,
    onHistoryStep: props.onHistoryStep,
    onRestored: props.onRestored,
  });
  const initialSelectionRef = useRef(props.initialSelection ?? 0);
  useEffect(() => {
    const input = inputRef.current;
    if (!input || initialSelectionRef.current === 0) return;
    const end = input.editBuffer.stringIndexToCellOffset(initialSelectionRef.current);
    input.cursorOffset = end;
    input.setSelection(0, end);
  }, []);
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
          <history-input
            id={id}
            ref={inputRef}
            value={value}
            focused={focused}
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
