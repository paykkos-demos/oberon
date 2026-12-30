import { textPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";
import type { VisibleLines } from "./use-viewport-sync";

const PADDING = 1;

interface LineNumbersProps {
  lines: VisibleLines;
  focused: boolean;
  surface: string;
}

export function LineNumbers({ lines, focused, surface }: LineNumbersProps) {
  const digits = Math.max(1, String(lines.total).length);
  const color = focused ? palette.textDim : palette.muted;

  return (
    <box
      ref={textPointer}
      flexDirection="column"
      width={digits + PADDING * 2}
      flexShrink={0}
      paddingX={PADDING}
      backgroundColor={surface}
    >
      {Array.from({ length: lines.height }, (_, row) => {
        const number = lines.first + row + 1;
        return (
          <text key={row} fg={color} textAlign="right" height={1}>
            {number <= lines.total ? String(number) : ""}
          </text>
        );
      })}
    </box>
  );
}
