import { palette } from "../shared/theme";
import { Tab } from "./Tab";
import { intoRows, type TabBarTab } from "./tab-rows";

export interface TabBarProps {
  width: number;
  focused: boolean;
  tabs: TabBarTab[];
  activePath: string | null;
  peekPath: string | null;
  onActivate: (path: string) => void;
  onKeep: (path: string) => void;
  onClose: (path: string) => void;
}

export function TabBar({ width, focused, tabs, activePath, peekPath, onActivate, onKeep, onClose }: TabBarProps) {
  const rows = intoRows(tabs, width);

  return (
    <box
      flexDirection="column"
      backgroundColor={focused ? palette.surfaceFocus : palette.panel}
      flexShrink={0}
      minHeight={1}
      // The tooltip of a × reaches over the code, and over the rows of tabs below.
      zIndex={1}
    >
      {rows.map((row, index) => (
        <box key={row[0].path} flexDirection="row" alignItems="flex-start" zIndex={rows.length - index}>
          {row.map((tab) => (
            <Tab
              key={tab.path}
              tab={tab}
              active={tab.path === activePath}
              peek={tab.path === peekPath}
              topmost={index === 0}
              onActivate={onActivate}
              onKeep={onKeep}
              onClose={onClose}
            />
          ))}
        </box>
      ))}
    </box>
  );
}
