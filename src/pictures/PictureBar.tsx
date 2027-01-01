import type { ReactNode } from "react";
import { IconButton } from "../shared/IconButton";
import { palette } from "../shared/theme";
import type { Picture } from "./load-picture";

const KILOBYTE = 1024;

function sizeText(bytes: number): string {
  if (bytes < KILOBYTE) return `${bytes} B`;
  const kilobytes = bytes / KILOBYTE;
  return kilobytes < KILOBYTE ? `${kilobytes.toFixed(1)} KB` : `${(kilobytes / KILOBYTE).toFixed(1)} MB`;
}

const describe = ({ width, height, format, fileSize }: Picture) => `${width} × ${height}  ${format}  ${sizeText(fileSize)}`;

interface PictureBarProps {
  /** Missing while the picture is loading, and while the text of an SVG is shown. */
  picture?: Picture | null;
  children?: ReactNode;
}

/** The row above a picture: buttons, and what kind of picture it is. */
export function PictureBar({ picture, children }: PictureBarProps) {
  return (
    // The tooltips of the buttons reach over the picture.
    <box flexDirection="row" flexShrink={0} height={1} gap={1} zIndex={1}>
      {children}
      <box flexGrow={1} flexShrink={1} flexBasis={0} height={1} overflow="hidden" alignItems="flex-end">
        {picture && (
          <text fg={palette.textDim} wrapMode="none" selectable={false}>
            {describe(picture)}
          </text>
        )}
      </box>
    </box>
  );
}

/** Switches an SVG between its picture and its text. */
export function TextSwitch({ showsText, onToggle }: { showsText: boolean; onToggle: () => void }) {
  return showsText ? (
    <IconButton icon="show picture" label="Show the picture of this text" active={false} onPress={onToggle} />
  ) : (
    <IconButton icon="edit text" label="Edit the text of this picture" active={false} onPress={onToggle} />
  );
}
