import { useOverlay } from "./overlay-store";
import { palette } from "./theme";

const FRAME_WIDTH = 4;

interface TooltipProps {
  text: string;
  /** The place inside the parent, from its left or its right side. */
  top: number;
  left?: number;
  right?: number;
}

export function Tooltip({ text, top, left, right }: TooltipProps) {
  const overlayRef = useOverlay();

  return (
    <box
      ref={overlayRef}
      position="absolute"
      top={top}
      left={left}
      right={right}
      // Without a width it is squeezed into its parent.
      width={Bun.stringWidth(text) + FRAME_WIDTH}
      border
      borderStyle="rounded"
      borderColor={palette.muted}
      backgroundColor={palette.surfaceHover}
      paddingX={1}
      zIndex={1}
      // The tooltip is not part of its tab: it closes when the pointer moves onto it.
      onMouseOver={(event) => event.stopPropagation()}
    >
      <text fg={palette.text} wrapMode="none" selectable={false}>
        {text}
      </text>
    </box>
  );
}
