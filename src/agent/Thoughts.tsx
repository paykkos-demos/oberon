import { useState } from "react";
import { ButtonIcon } from "../icons/ButtonIcon";
import { iconColor } from "../shared/icon-color";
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
  const color = iconColor(hovered, palette.muted);
  const background = hovered ? palette.surfaceHover : undefined;

  return (
    <box flexDirection="column" flexShrink={0}>
      <box
        ref={handPointer}
        flexDirection="row"
        gap={1}
        flexShrink={0}
        alignSelf="flex-start"
        backgroundColor={background}
        onMouseOver={() => setHovered(true)}
        onMouseOut={() => setHovered(false)}
        onMouseDown={(event) => {
          if (event.button === 0) setOpen(!isOpen);
        }}
      >
        <ButtonIcon name={isOpen ? "open" : "closed"} color={color} background={background} isHot={hovered} />
        <text fg={color} selectable={false}>
          {isDone ? "Thoughts" : "Thinking…"}
        </text>
      </box>
      {isOpen && (
        <box flexShrink={0} paddingLeft={3}>
          <text fg={palette.muted} wrapMode="word" flexShrink={0}>
            {text.trim()}
          </text>
        </box>
      )}
    </box>
  );
}
