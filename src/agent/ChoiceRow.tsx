import { useState } from "react";
import { handPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";

interface ChoiceRowProps {
  /** Shown before the label, such as a checkbox. */
  mark?: string;
  label: string;
  description?: string;
  onChoose: () => void;
}

/** One of the options that the agent offers. */
export function ChoiceRow({ mark = "›", label, description, onChoose }: ChoiceRowProps) {
  const [hovered, setHovered] = useState(false);

  return (
    <box
      ref={handPointer}
      flexDirection="row"
      flexShrink={0}
      gap={1}
      paddingX={1}
      backgroundColor={hovered ? palette.surfaceHover : palette.field}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      // Not on release: a text selection can end here.
      onMouseDown={(event) => {
        if (event.button === 0) onChoose();
      }}
    >
      <text fg={palette.highlight} flexShrink={0} selectable={false}>
        {mark}
      </text>
      <text fg={hovered ? palette.text : palette.accent} wrapMode="word" flexShrink={0} maxWidth="60%" selectable={false}>
        {label}
      </text>
      {description && (
        <text fg={hovered ? palette.textDim : palette.muted} wrapMode="word" flexGrow={1} flexShrink={1} flexBasis={0} selectable={false}>
          {description}
        </text>
      )}
    </box>
  );
}
