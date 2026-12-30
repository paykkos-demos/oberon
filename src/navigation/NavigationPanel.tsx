import type { ReactNode } from "react";
import { palette } from "../shared/theme";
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
  /** The number of changed files, shown on the version control tab. */
  changeCount: number;
  /** The content of the first tab. It stays mounted while another tab is shown, to keep its scroll position. */
  fileTree: ReactNode;
}

export function NavigationPanel({
  width,
  focused,
  activeTab,
  onToggle,
  onSelect,
  changeCount,
  fileTree,
}: NavigationPanelProps) {
  const surface = focused ? palette.surfaceFocus : palette.panel;
  const activeLabel = NAVIGATION_TABS.find((tab) => tab.id === activeTab)?.label.toLowerCase();
  const isFileTree = activeTab === "files";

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
            count={tab.id === "version-control" ? changeCount : 0}
            onPress={() => onToggle(tab.id)}
          />
        ))}
      </box>
      <box flexGrow={1} flexShrink={1} flexBasis={0} minWidth={0} visible={isFileTree}>
        {fileTree}
      </box>
      {activeTab !== null && !isFileTree && (
        <box flexGrow={1} flexShrink={1} flexBasis={0} paddingX={1} alignItems="center" justifyContent="center">
          <text fg={palette.muted}>not implemented yet</text>
        </box>
      )}
    </box>
  );
}
