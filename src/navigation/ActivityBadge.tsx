import { palette } from "../shared/theme";
import { WorkingLight } from "../shared/WorkingLight";

const LIGHT_WIDTH = 4;

const SIGNS = {
  asking: { sign: "?", color: palette.highlight },
  failed: { sign: "!", color: palette.gitDeleted },
  finished: { sign: "✓", color: palette.gitAdded },
};

export interface ActivityBadgeProps {
  activity: "working" | keyof typeof SIGNS;
  /** The background of the tab. */
  surface: string;
}

/** What goes on behind a tab, in the bottom right corner of its parent. */
export function ActivityBadge({ activity, surface }: ActivityBadgeProps) {
  if (activity === "working") {
    return (
      <box position="absolute" bottom={0} right={0} backgroundColor={surface}>
        <WorkingLight count={LIGHT_WIDTH} surface={surface} />
      </box>
    );
  }
  const { sign, color } = SIGNS[activity];
  return (
    <box position="absolute" bottom={0} right={0} paddingX={1} backgroundColor={color}>
      <text fg={palette.background} selectable={false}>
        {sign}
      </text>
    </box>
  );
}
