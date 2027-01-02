import { palette } from "../shared/theme";
import { IconButton } from "../shared/IconButton";

export interface ResultHeaderProps {
  /** The number of results, or what is wrong with the query. */
  summary: string;
  hasError: boolean;
  hasResults: boolean;
  areAllCollapsed: boolean;
  onToggleAll: () => void;
}

/** The summary, and a line that is empty except for the button that collapses or expands all files. */
export function ResultHeader({ summary, hasError, hasResults, areAllCollapsed, onToggleAll }: ResultHeaderProps) {
  if (summary === "") return null;

  return (
    // The button's tooltip reaches over the results.
    <box flexDirection="column" flexShrink={0} paddingX={1} zIndex={1}>
      <text fg={hasError ? palette.gitDeleted : palette.textDim} wrapMode="word" flexShrink={0} selectable={false}>
        {summary}
      </text>
      {hasResults && (
        <box flexDirection="row" flexShrink={0} justifyContent="center">
          <IconButton
            // The same arrows as in the rows of the files.
            picture={areAllCollapsed ? "allClosed" : "allOpen"}
            label={areAllCollapsed ? "Expand all" : "Collapse all"}
            active={false}
            onPress={onToggleAll}
          />
        </box>
      )}
    </box>
  );
}
