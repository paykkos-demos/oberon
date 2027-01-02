import { useState } from "react";
import { iconPng } from "../icons";
import { handPointer } from "../shared/mouse-pointer";
import { useRepaintToken } from "../shared/repaint-store";
import { shortPath } from "../shared/short-path";
import { palette } from "../shared/theme";
import { noBranchText } from "../version-control/git-status";

const ICON_SCALE = 1.45;

interface StatusBarProps {
  /** Null outside a git repository. */
  branch: string | null;
  /** The open folder, shown when it has no branch. */
  folder: string;
  /** Why git failed, or null. */
  error: string | null;
  /** False until git has answered, which leaves the bar empty. */
  isRead: boolean;
  /** A click on the branch. */
  onBranch: () => void;
}

export function StatusBar({ branch, folder, error, isRead, onBranch }: StatusBarProps) {
  useRepaintToken();
  const [hovered, setHovered] = useState(false);
  const background = hovered ? palette.surfaceHover : palette.panel;
  const color = hovered ? palette.text : palette.textDim;

  return (
    <box flexDirection="row" gap={1} height={1} flexShrink={0} paddingX={1} backgroundColor={palette.panel}>
      {branch !== null && (
        <box
          ref={handPointer}
          flexDirection="row"
          gap={1}
          height={1}
          paddingX={1}
          flexShrink={0}
          backgroundColor={background}
          onMouseOver={() => setHovered(true)}
          onMouseOut={() => setHovered(false)}
          // On release, so that the picker does not get the release of this click.
          onMouseUp={(event) => {
            if (event.button === 0) onBranch();
          }}
        >
          <image source={iconPng("git", 32, { background, color, scale: ICON_SCALE })} protocol="auto" fit="fit" width={2} height={1} flexShrink={0} />
          <text fg={color} wrapMode="none" flexShrink={0} selectable={false}>
            {branch}
          </text>
        </box>
      )}
      {branch === null && isRead && (
        <box flexDirection="row" gap={1} flexGrow={1} flexShrink={1} minWidth={0} paddingX={1}>
          <text fg={palette.textDim} wrapMode="none" truncate minWidth={0} flexShrink={1} selectable={false}>
            {shortPath(folder)}
          </text>
          <text fg={palette.muted} wrapMode="none" flexShrink={0} selectable={false}>
            {noBranchText(error)}
          </text>
        </box>
      )}
    </box>
  );
}
