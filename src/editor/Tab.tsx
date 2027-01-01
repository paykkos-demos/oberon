import { useRef, useState } from "react";
import { TextAttributes } from "@opentui/core";
import { iconSourceForFile } from "../icons";
import { DOUBLE_CLICK_MS } from "../shared/double-click";
import { handPointer } from "../shared/mouse-pointer";
import { useRepaintToken } from "../shared/repaint-store";
import { tabColors } from "../shared/tab-colors";
import { CHANGE_LOOKS } from "../version-control/change-looks";
import { shortTabName, type TabBarTab } from "./tab-rows";

const ICON_WIDTH = 2;
const ICON_HEIGHT = 1;

interface TabProps {
  tab: TabBarTab;
  active: boolean;
  peek: boolean;
  topmost: boolean;
  onActivate: (path: string) => void;
  onKeep: (path: string) => void;
  onClose: (path: string) => void;
}

export function Tab({
  tab,
  active,
  peek,
  topmost,
  onActivate,
  onKeep,
  onClose,
}: TabProps) {
  const [hovered, setHovered] = useState(false);
  const [isCloseHovered, setCloseHovered] = useState(false);

  const lastClickRef = useRef(0);

  useRepaintToken();

  const handleClick = () => {
    const now = Date.now();
    if (now - lastClickRef.current < DOUBLE_CLICK_MS) onKeep(tab.path);
    else onActivate(tab.path);
    lastClickRef.current = now;
  };

  const colors = tabColors(active, hovered);
  const look = tab.change && CHANGE_LOOKS[tab.change];
  // As in VS Code, the dot only makes room for the × under the pointer.
  const showsDot = tab.isUnsaved && !isCloseHovered;
  const source = iconSourceForFile(tab.path, 32, colors.background);

  return (
    <box
      ref={handPointer}
      flexDirection="row"
      gap={1}
      border={topmost ? ["left", "right"] : ["top", "left", "right"]}
      borderStyle="rounded"
      borderColor={colors.border}
      backgroundColor={colors.background}
      paddingX={1}
      flexShrink={0}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      onMouseUp={handleClick}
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
        fg={look?.color ?? colors.foreground}
        wrapMode="none"
        flexShrink={0}
        attributes={
          (active ? TextAttributes.BOLD : 0) |
          (peek ? TextAttributes.ITALIC : 0) |
          (tab.change === "deleted" ? TextAttributes.STRIKETHROUGH : 0)
        }
      >
        {shortTabName(tab.name)}
      </text>
      {tab.label && (
        <text fg={colors.foreground} wrapMode="none" flexShrink={0} attributes={peek ? TextAttributes.ITALIC : 0}>
          {tab.label}
        </text>
      )}
      {look && (
        <text fg={look.color} flexShrink={0}>
          {look.letter}
        </text>
      )}
      <text
        fg={colors.foreground}
        flexShrink={0}
        onMouseOver={() => setCloseHovered(true)}
        onMouseOut={() => setCloseHovered(false)}
        onMouseUp={(e) => {
          if (!hovered) return;
          onClose(tab.path);
          e.stopPropagation();
        }}
      >
        {showsDot ? "●" : hovered ? "×" : " "}
      </text>
    </box>
  );
}
