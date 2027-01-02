import { BUTTON_ICON_WIDTH } from "../icons/ButtonIcon";
import { textPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";
import { FoldButton } from "./FoldButton";
import type { FoldMark } from "./fold-marks";
import type { VisibleLines } from "./use-viewport-sync";

const PADDING = 1;
const MARK_WIDTH = BUTTON_ICON_WIDTH;
/** Between the mark and the longest number. */
const MARK_GAP = 1;

interface LineNumbersProps {
  lines: VisibleLines;
  /** The blocks that can be folded, by their first line. */
  marks: ReadonlyMap<number, FoldMark>;
  focused: boolean;
  surface: string;
  onToggleFold: (line: number) => void;
}

export function LineNumbers({ lines, marks, focused, surface, onToggleFold }: LineNumbersProps) {
  const digits = Math.max(1, String(lines.total).length);
  const color = focused ? palette.textDim : palette.muted;

  return (
    <box ref={textPointer} flexDirection="column" width={MARK_WIDTH + MARK_GAP + digits + PADDING} flexShrink={0} backgroundColor={surface}>
      {lines.rows.map((line, row) => {
        const mark = marks.get(line);
        return (
          <box key={row} flexDirection="row" height={1}>
            {mark ? (
              <FoldButton key={line} isFolded={mark.isFolded} focused={focused} surface={surface} onToggle={() => onToggleFold(line)} />
            ) : (
              <box width={MARK_WIDTH} />
            )}
            <text fg={color} textAlign="right" width={MARK_GAP + digits} height={1}>
              {line < lines.total ? String(line + 1) : ""}
            </text>
          </box>
        );
      })}
    </box>
  );
}
