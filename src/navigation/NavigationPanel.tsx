import type { ReactNode } from "react";
import { CONTENT_MARGIN } from "../shared/layout";
import { SurfaceContext } from "../shared/surface-context";
import { palette } from "../shared/theme";
import type { ActivityBadgeProps } from "./ActivityBadge";
import { NAVIGATION_TABS, type NavigationTabId } from "./navigation-tabs";
import { NavigationTab, TAB_WIDTH } from "./NavigationTab";

const BORDER_WIDTH = 2;
/** The width while no tab is active, and only the tabs are shown. */
export const COLLAPSED_WIDTH = TAB_WIDTH + BORDER_WIDTH;

export interface NavigationPanelProps {
  width: number;
  focused: boolean;
  activeTab: NavigationTabId | null;
  onToggle: (tab: NavigationTabId) => void;
  onSelect: () => void;
  /** The numbers shown on the tabs, unless they are 0. */
  counts: Partial<Record<NavigationTabId, number>>;
  /** What the agent is doing, shown on its tab. */
  agentActivity: ActivityBadgeProps["activity"] | null;
  /** The content of the tabs. All of it stays mounted, so each keeps its scroll position while another is shown. */
  contents: Record<NavigationTabId, ReactNode>;
}

export function NavigationPanel({
  width,
  focused,
  activeTab,
  onToggle,
  onSelect,
  counts,
  agentActivity,
  contents,
}: NavigationPanelProps) {
  const surface = focused ? palette.surfaceFocus : palette.panel;
  const activeLabel = NAVIGATION_TABS.find((tab) => tab.id === activeTab)?.label.toLowerCase();

  return (
    <box
      border
      borderStyle="rounded"
      borderColor={focused ? palette.highlight : palette.borderDim}
      title={activeLabel && ` ${activeLabel} `}
      titleColor={focused ? palette.text : palette.textDim}
      titleAlignment="center"
      backgroundColor={surface}
      flexDirection="row"
      flexShrink={0}
      width={width}
      // Tooltips reach over the code editor, which would otherwise be drawn on top of them.
      zIndex={1}
      onMouseDown={onSelect}
      onMouseUp={onSelect}
      onMouseScroll={onSelect}
    >
      <box flexDirection="column" width={TAB_WIDTH} flexShrink={0} zIndex={1} backgroundColor={palette.panel}>
        {NAVIGATION_TABS.map((tab) => (
          <NavigationTab
            key={tab.id}
            tab={tab}
            active={tab.id === activeTab}
            count={counts[tab.id] ?? 0}
            activity={tab.id === "agent" ? agentActivity : null}
            onPress={() => onToggle(tab.id)}
          />
        ))}
      </box>
      {NAVIGATION_TABS.map(({ id }) => (
        <box
          key={id}
          flexGrow={1}
          flexShrink={1}
          flexBasis={0}
          minWidth={0}
          paddingX={CONTENT_MARGIN}
          visible={id === activeTab}
        >
          <SurfaceContext value={surface}>{contents[id]}</SurfaceContext>
        </box>
      ))}
    </box>
  );
}
