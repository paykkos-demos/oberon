import { IconButton } from "../shared/IconButton";
import { palette } from "../shared/theme";
import { CHANGE_KEYS } from "./change-keys";
import { changeStarts, type FileDiff } from "./file-diff";

interface ChangeBarProps {
  diff: FileDiff;
  onGo: (direction: 1 | -1) => void;
}

/** The row above the changes of a file: buttons that go from one to the next, and how much has changed. */
export function ChangeBar({ diff, onGo }: ChangeBarProps) {
  const count = changeStarts(diff).length;
  const linesOf = (kind: string) => diff.lines.filter((line) => line.kind === kind).length;

  return (
    // The tooltips of the buttons reach over the text.
    <box flexDirection="row" flexShrink={0} height={1} gap={1} zIndex={1}>
      {count > 0 && (
        <>
          <IconButton icon="↑" label={`Previous change (${CHANGE_KEYS.previous})`} active={false} onPress={() => onGo(-1)} />
          <IconButton icon="↓" label={`Next change (${CHANGE_KEYS.next})`} active={false} onPress={() => onGo(1)} />
          <text fg={palette.textDim} flexShrink={0} wrapMode="none" selectable={false}>
            {count === 1 ? "1 change" : `${count} changes`}
          </text>
          <text fg={palette.gitAdded} flexShrink={0} wrapMode="none" selectable={false}>
            {`+${linesOf("added")}`}
          </text>
          <text fg={palette.gitDeleted} flexShrink={0} wrapMode="none" selectable={false}>
            {`-${linesOf("removed")}`}
          </text>
        </>
      )}
      {diff.from !== undefined && (
        <text fg={palette.textDim} flexShrink={1} minWidth={0} wrapMode="none" truncate selectable={false}>
          {`from ${diff.from}`}
        </text>
      )}
    </box>
  );
}
