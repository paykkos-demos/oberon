import { useRef, useState, type ReactNode } from "react";
import { textPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";
import type { EditCarets, HistoryStep, RestoredText } from "../shared/undo-history";
import { useEditHistory } from "../shared/use-edit-history";
import type { HistoryInput } from "./HistoryInput";
import "./HistoryInput";
import { searchFieldId, type SearchFieldId } from "./search-store";

/** With less space than this, the buttons move below the field. */
const MIN_WIDTH = 12;

interface SearchFieldProps {
  id: SearchFieldId;
  label: string;
  value: string;
  /** Whether the field gets the keys. */
  focused: boolean;
  restored: RestoredText | null;
  onEdit: (value: string, carets: EditCarets) => void;
  onHistoryStep: (step: HistoryStep) => void;
  onRestored: () => void;
  onActivate: () => void;
  /** Buttons on the right of the field. */
  children?: ReactNode;
}

/** A text field with a label above it. It has no frame, only a dark background. */
export function SearchField(props: SearchFieldProps) {
  const { id, label, value, focused, onActivate, children } = props;
  const inputRef = useRef<HistoryInput | null>(null);
  const idRef = useRef<string | null>(id);
  useEditHistory({
    textareaRef: inputRef,
    loadedPathRef: idRef,
    isEmpty: false,
    content: value,
    restored: props.restored,
    onContent: props.onEdit,
    onHistoryStep: props.onHistoryStep,
    onRestored: props.onRestored,
  });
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
            id={searchFieldId(id)}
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
