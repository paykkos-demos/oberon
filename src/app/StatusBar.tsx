import { iconPng } from "../icons";
import { useRepaintToken } from "../shared/repaint-store";
import { palette } from "../shared/theme";

const ICON = { background: palette.panel, color: palette.textDim, scale: 1.45 };

interface StatusBarProps {
  /** Null outside a git repository, which leaves the bar empty. */
  branch: string | null;
}

export function StatusBar({ branch }: StatusBarProps) {
  useRepaintToken();

  return (
    <box flexDirection="row" gap={1} height={1} flexShrink={0} paddingX={2} backgroundColor={palette.panel}>
      {branch !== null && (
        <>
          <image source={iconPng("git", 32, ICON)} protocol="auto" fit="fit" width={2} height={1} flexShrink={0} />
          <text fg={palette.textDim} wrapMode="none" flexShrink={0} selectable={false}>
            {branch}
          </text>
        </>
      )}
    </box>
  );
}
