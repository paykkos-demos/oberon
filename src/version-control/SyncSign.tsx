import type { KeyEvent } from "@opentui/core";
import { ButtonIcon } from "../icons/ButtonIcon";
import { palette } from "../shared/theme";
import { SIGN_COLOR } from "./branch-text";
import type { RowTooltip } from "./row-tooltip";
import { RowButton, rowButtonWidth } from "./RowButton";

/** With an empty cell between the icon and the count, if there is one. */
const labelOf = (count: string) => (count === "" ? "" : ` ${count}`);

/** Of a column with these counts. Without any sign in it, the column takes no room. */
export const signsWidth = (counts: (string | null)[]) =>
  Math.max(0, ...counts.map((count) => (count === null ? 0 : rowButtonWidth(labelOf(count)))));

interface SyncSignProps {
  /** Unique in the modal. */
  name: string;
  icon: "push" | "pull";
  /** How many commits. Empty if it is not known, and null for no sign. */
  count: string | null;
  /** That of its column. */
  width: number;
  background: string;
  selected: boolean;
  tooltip: string;
  /** Without it, the sign is no button. */
  onPress?: () => void;
  onTooltip: (tooltip: RowTooltip | null) => void;
  onKey: (key: KeyEvent) => boolean;
}

/** What a branch has to push or to pull. Both look the same and only differ in their arrow, also if they cannot be pressed. */
export function SyncSign({ count, width, onPress, ...button }: SyncSignProps) {
  if (width === 0) return null;
  if (count === null) return <box width={width} marginLeft={1} flexShrink={0} />;
  if (onPress) return <RowButton {...button} label={labelOf(count)} color={SIGN_COLOR} tooltipToLeft width={width} onPress={onPress} />;
  const color = button.selected ? palette.markedText : SIGN_COLOR;
  return (
    <box flexDirection="row" width={width} height={1} marginLeft={1} paddingX={1} flexShrink={0}>
      <ButtonIcon name={button.icon} color={color} background={button.background} isHot={false} />
      <text fg={color} wrapMode="none" selectable={false}>
        {labelOf(count)}
      </text>
    </box>
  );
}
