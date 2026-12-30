import { palette } from "../shared/theme";
import { Tab } from "./Tab";
import { intoRows, type TabBarTab } from "./tab-rows";

export interface TabBarProps {
  width: number;
  focused: boolean;
  tabs: TabBarTab[];
  activePath: string | null;
  onActivate: (path: string) => void;
  onClose: (path: string) => void;
}

export function TabBar({ width, focused, tabs, activePath, onActivate, onClose }: TabBarProps) {
  const rows = intoRows(tabs, width);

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
