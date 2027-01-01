import { useState } from "react";
import { useRenderer } from "@opentui/react";
import { iconSourceForNavigation } from "../icons";
import { cellSize } from "../shared/cell-size";
import { handPointer } from "../shared/mouse-pointer";
import { useRepaintToken } from "../shared/repaint-store";
import { tabColors } from "../shared/tab-colors";
import { ActivityBadge, type ActivityBadgeProps } from "./ActivityBadge";
import { CountBadge } from "./CountBadge";
import type { NavigationTabInfo } from "./navigation-tabs";
import { Tooltip } from "../shared/Tooltip";
import { useTooltip } from "../shared/use-tooltip";

export const TAB_WIDTH = 8;
export const TAB_HEIGHT = 3;

interface NavigationTabProps {
  tab: NavigationTabInfo;
  active: boolean;
  /** Shown in the corner, unless it is 0. */
  count: number;
  /** Shown in the lower corner, unless it is null. */
  activity: ActivityBadgeProps["activity"] | null;
  onPress: () => void;
}

export function NavigationTab({ tab, active, count, activity, onPress }: NavigationTabProps) {
  const [hovered, setHovered] = useState(false);
  const tooltip = useTooltip();
  const cell = cellSize(useRenderer());
  useRepaintToken();

  const { background, foreground } = tabColors(active, hovered);
  // The picture has the exact shape of the tab. OpenTUI places a smaller one on whole cells only,
  // which puts it off the middle.
  const height = Math.round(TAB_HEIGHT * cell.height);
  const aspect = (TAB_WIDTH * cell.width) / (TAB_HEIGHT * cell.height);

  return (
    <box
      ref={handPointer}
      backgroundColor={background}
      width={TAB_WIDTH}
      height={TAB_HEIGHT}
      flexShrink={0}
      onMouseOver={() => {
        setHovered(true);
        tooltip.wait();
      }}
      onMouseOut={() => {
        setHovered(false);
        tooltip.hide();
      }}
      // Not on release: a text selection dragged out of the editor can end here.
      onMouseDown={(event) => {
        tooltip.hide();
        if (event.button === 0) onPress();
      }}
    >
      <image
        source={iconSourceForNavigation(tab.id, height, { background, color: foreground, aspect })}
        protocol="auto"
        fit="fill"
        width={TAB_WIDTH}
        height={TAB_HEIGHT}
        flexShrink={0}
      />
      {count > 0 && <CountBadge count={count} />}
      {activity && <ActivityBadge activity={activity} surface={background} />}
      {tooltip.visible && <Tooltip text={tab.label} top={-1} left={TAB_WIDTH - 1} />}
      {/* Takes the mouse for the whole tab, also where the tooltip covers it. */}
      <box position="absolute" top={0} left={0} width={TAB_WIDTH} height={TAB_HEIGHT} zIndex={2} />
    </box>
  );
}
