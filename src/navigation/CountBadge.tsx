import { palette } from "../shared/theme";

const MAX_COUNT = 99;

/** A number in the top right corner of its parent. */
export function CountBadge({ count }: { count: number }) {
  return (
    <box position="absolute" top={0} right={0} paddingX={1} backgroundColor={palette.accent}>
      <text fg={palette.background} wrapMode="none" selectable={false}>
        {count > MAX_COUNT ? `${MAX_COUNT}+` : String(count)}
      </text>
    </box>
  );
}
