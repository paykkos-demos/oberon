import { useState } from "react";
import { handPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";

interface ThoughtsProps {
  text: string;
  isDone: boolean;
}

/** The reasoning of the model, which is hidden until its title is pressed. */
export function Thoughts({ text, isDone }: ThoughtsProps) {
  const [isOpen, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);

  return (
    <box flexDirection="column" flexShrink={0}>
      <box
        ref={handPointer}
        flexShrink={0}
        alignSelf="flex-start"
        backgroundColor={hovered ? palette.surfaceHover : undefined}
        onMouseOver={() => setHovered(true)}
        onMouseOut={() => setHovered(false)}
        onMouseDown={(event) => {
          if (event.button === 0) setOpen(!isOpen);
        }}
      >
        <text fg={hovered ? palette.text : palette.muted} selectable={false}>
          {`${isOpen ? "▾" : "▸"} ${isDone ? "Thoughts" : "Thinking…"}`}
        </text>
      </box>
      {isOpen && (
        <box flexShrink={0} paddingLeft={2}>
          <text fg={palette.muted} wrapMode="word" flexShrink={0}>
            {text.trim()}
          </text>
        </box>
      )}
    </box>
  );
}
