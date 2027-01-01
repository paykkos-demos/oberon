import { ChangeView } from "../changes/ChangeView";
import type { CodeEditorPanelProps } from "./editor-panel-props";
import type { EditorTab } from "./editor-tab";

interface TabChangesProps extends Pick<CodeEditorPanelProps, "focused" | "scrollOffsets" | "carets" | "onScrollOffset" | "onCaret" | "onSelect"> {
  tab: EditorTab;
}

/** The changes of a file, in a tab that was opened from the list of changed files. */
export function TabChanges({ tab, focused, scrollOffsets, carets, onScrollOffset, onCaret, onSelect }: TabChangesProps) {
  // Reading them takes a moment, which is too short for a message.
  if (!tab.changes?.diff) return <box flexGrow={1} />;
  return (
    <ChangeView
      key={tab.id}
      diff={tab.changes.diff}
      filetype={tab.filetype}
      focused={focused}
      scroll={scrollOffsets[tab.path]}
      caret={carets[tab.path]}
      onScrollOffset={(offset) => onScrollOffset(tab.path, offset)}
      onCaret={(caret) => onCaret(tab.path, caret)}
      onSelect={onSelect}
    />
  );
}
