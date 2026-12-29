import { useState } from "react";
import { TextAttributes } from "@opentui/core";
import { iconSourceForFile } from "../icons";
import { useRepaintToken } from "../shared/repaint-store";
import { palette } from "../shared/theme";
import { shortTabName, type TabBarTab } from "./tab-rows";

const ICON_WIDTH = 2;
const ICON_HEIGHT = 1;

interface TabProps {
  tab: TabBarTab;
  active: boolean;
  topmost: boolean;
  onActivate: (path: string) => void;
  onClose: (path: string) => void;
}

export function Tab({
  tab,
  active,
  topmost,
  onActivate,
  onClose,
}: TabProps) {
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
        {shortTabName(tab.name)}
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
