import path from "node:path";
import { useRenderer } from "@opentui/react";
import { iconSourceForInfo } from "../icons";
import { TAB_HEIGHT } from "../navigation/NavigationTab";
import { cellSize } from "../shared/cell-size";
import { useRepaintToken } from "../shared/repaint-store";
import { inOneLine } from "../shared/short-path";
import { palette } from "../shared/theme";

/**
 * The picture is one row higher than a tab, with the icon in its middle. So its center is between two rows, as the center of the name
 * and the type is. Pictures start at whole rows, so with an odd height they could never match.
 */
const PICTURE_HEIGHT = TAB_HEIGHT + 1;
const PICTURE_WIDTH = 2 * TAB_HEIGHT;
const ROWS_ABOVE_NAME = (PICTURE_HEIGHT - 2) / 2;

interface InfoHeaderProps {
  file: string;
  isDirectory: boolean;
  type: string;
}

/** The icon of the tree, as large as the icons in the navigation panel, with the name and type beside it. */
export function InfoHeader({ file, isDirectory, type }: InfoHeaderProps) {
  const cell = cellSize(useRenderer());
  useRepaintToken();
  const height = Math.round(PICTURE_HEIGHT * cell.height);
  const aspect = (PICTURE_WIDTH * cell.width) / (PICTURE_HEIGHT * cell.height);

  return (
    <box flexDirection="row" gap={2} flexShrink={0} minHeight={PICTURE_HEIGHT}>
      <image
        source={iconSourceForInfo(file, isDirectory, height, {
          background: palette.panel,
          aspect,
          scale: TAB_HEIGHT / PICTURE_HEIGHT,
        })}
        protocol="auto"
        fit="fill"
        width={PICTURE_WIDTH}
        height={PICTURE_HEIGHT}
        flexShrink={0}
      />
      {/* From the top, so that only the end of a long name leaves the middle. */}
      <box flexDirection="column" paddingTop={ROWS_ABOVE_NAME} flexGrow={1} flexShrink={1} flexBasis={0}>
        <text fg={palette.text} wrapMode="char" flexShrink={0} selectable={false}>
          {inOneLine(path.basename(file) || file)}
        </text>
        <text fg={palette.textDim} flexShrink={0} selectable={false}>
          {type}
        </text>
      </box>
    </box>
  );
}
