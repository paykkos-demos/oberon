import { useTerminalDimensions } from "@opentui/react";
import { TREE_PANEL_WIDTH, PANEL_GAP } from "../shared/layout";
import { palette } from "../shared/theme";
import { Tab } from "./Tab";
import { intoRows, type TabBarTab } from "./tab-rows";

export interface TabBarProps {
  focused: boolean;
  tabs: TabBarTab[];
  activePath: string | null;
  onActivate: (path: string) => void;
  onClose: (path: string) => void;
}

function useStripWidth(): number {
  const { width } = useTerminalDimensions();
  return Math.max(0, width - TREE_PANEL_WIDTH - PANEL_GAP - 1);
}

export function TabBar({ focused, tabs, activePath, onActivate, onClose }: TabBarProps) {
  const available = useStripWidth();
  const rows = intoRows(tabs, available);

  return (
    <box
      flexDirection="column"
      backgroundColor={focused ? palette.surfaceFocus : palette.panel}
      flexShrink={0}
      minHeight={1}
    >
      {rows.map((row, index) => (
        <box key={row[0].path} flexDirection="row" alignItems="flex-start">
          {row.map((tab) => (
            <Tab
              key={tab.path}
              tab={tab}
              active={tab.path === activePath}
              topmost={index === 0}
              onActivate={onActivate}
              onClose={onClose}
            />
          ))}
        </box>
      ))}
    </box>
  );
}
