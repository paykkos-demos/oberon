import os from "node:os";
import { iconPng } from "../icons";
import { useRepaintToken } from "../shared/repaint-store";
import { palette } from "../shared/theme";
import { noBranchText } from "../version-control/git-status";

const ICON = { background: palette.panel, color: palette.textDim, scale: 1.45 };

interface StatusBarProps {
  /** Null outside a git repository. */
  branch: string | null;
  /** The open folder, shown when it has no branch. */
  folder: string;
  /** Why git failed, or null. */
  error: string | null;
  /** False until git has answered, which leaves the bar empty. */
  isRead: boolean;
}

/** The path with `~` for the home folder. */
export function shortPath(folder: string, home = os.homedir()): string {
  return folder === home || folder.startsWith(`${home}/`) ? `~${folder.slice(home.length)}` : folder;
}

export function StatusBar({ branch, folder, error, isRead }: StatusBarProps) {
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
      {branch === null && isRead && (
        <>
          <text fg={palette.textDim} wrapMode="none" truncate minWidth={0} flexShrink={1} selectable={false}>
            {shortPath(folder)}
          </text>
          <text fg={palette.muted} wrapMode="none" flexShrink={0} selectable={false}>
            {noBranchText(error)}
          </text>
        </>
      )}
    </box>
  );
}
