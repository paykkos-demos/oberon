import { useState } from "react";
import { TextAttributes } from "@opentui/core";
import { useTerminalDimensions } from "@opentui/react";
import { iconSourceForFile } from "../../utils/icons";
import { useRepaintToken } from "../../utils/repaint";
import { palette } from "../../theme";
import { TREE_PANEL_WIDTH, PANEL_GAP } from "../../layout";

export interface TabBarTab {
  path: string;
  name: string;
}

export interface TabBarProps {
  focused: boolean;
  tabs: TabBarTab[];
  activePath: string | null;
  onActivate: (path: string) => void;
  onClose: (path: string) => void;
}

const TAB_NAME_MAX = 24;
const ICON_WIDTH = 2;
const ICON_HEIGHT = 1;
const CHIP_CHROME = 9;

function useStripWidth(): number {
  const { width } = useTerminalDimensions();
  return Math.max(0, width - TREE_PANEL_WIDTH - PANEL_GAP - 1);
}

function tabWidth(name: string): number {
  return Math.min(name.length, TAB_NAME_MAX) + CHIP_CHROME;
}

function intoRows(tabs: TabBarTab[], available: number) {
  const rows: TabBarTab[][] = [];
  let row: TabBarTab[] = [];
  let used = 0;

  for (const tab of tabs) {
    const width = tabWidth(tab.name);
    if (row.length > 0 && used + width > available) {
      rows.push(row);
      row = [];
      used = 0;
    }
    row.push(tab);
    used += width;
  }
  if (row.length > 0) rows.push(row);

  return rows;
}

function Tab({
  tab,
  active,
  topmost,
  onActivate,
  onClose,
}: {
  tab: TabBarTab;
  active: boolean;
  topmost: boolean;
  onActivate: (path: string) => void;
  onClose: (path: string) => void;
}) {
  const [hovered, setHovered] = useState(false);

  useRepaintToken();

  const backgroundColor = active
    ? palette.surfaceFocus
    : hovered
      ? palette.surfaceHover
      : palette.panel;
  const borderColor = active ? palette.accent : hovered ? palette.muted : palette.borderDim;
  const fg = active || hovered ? palette.text : palette.textDim;
  const source = iconSourceForFile(tab.path, 32, backgroundColor);
  const name =
    tab.name.length > TAB_NAME_MAX
      ? `${tab.name.slice(0, TAB_NAME_MAX - 1)}…`
      : tab.name;

  return (
    <box
      flexDirection="row"
      gap={1}
      border={topmost ? ["left", "right"] : ["top", "left", "right"]}
      borderStyle="rounded"
      borderColor={borderColor}
      backgroundColor={backgroundColor}
      paddingX={1}
      flexShrink={0}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      onMouseUp={() => onActivate(tab.path)}
    >
      <image
        source={source}
        protocol="auto"
        fit="fit"
        width={ICON_WIDTH}
        height={ICON_HEIGHT}
        flexShrink={0}
      />
      <text
        fg={fg}
        wrapMode="none"
        flexShrink={0}
        attributes={active ? TextAttributes.BOLD : undefined}
      >
        {name}
      </text>
      <text
        fg={fg}
        flexShrink={0}
        onMouseUp={(e) => {
          if (!hovered) return;
          onClose(tab.path);
          e.stopPropagation();
        }}
      >
        {hovered ? "×" : " "}
      </text>
    </box>
  );
}

/**
 * The tab bar: a strip of tabs, one per open file, with the active one raised and
 * bold, wrapping into as many rows as the open files need.
 *
 * The bar is fully presentational. It is handed the tabs, the active path, and the
 * callbacks, and it renders exactly what it is given. The rows are packed by hand,
 * from the columns the strip actually has, rather than by the layout engine, so
 * the topmost row can be drawn without a top border of its own: the panel above
 * already carries that line, in its title. When no file is open, the bar is an
 * empty strip rather than a row of nothing, so the editor's chrome stays intact
 * with no tabs to show.
 */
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