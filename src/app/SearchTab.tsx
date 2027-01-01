import { useMemo } from "react";
import { useEditorStore } from "../editor/editor-store";
import { fileTabs } from "../editor/editor-tab";
import { useTreeStore } from "../file-tree/tree-store";
import type { SearchMatch } from "../search/find-matches";
import { resultRows, resultSummary } from "../search/result-rows";
import { useSearchStore } from "../search/search-store";
import { SearchView } from "../search/SearchView";
import { useSearch } from "../search/use-search";

interface SearchTabProps {
  focused: boolean;
  onSelect: () => void;
}

/** Connects the search to its store and the editor. Apart from `CodeTreeView`, so typing only renders the search. */
export function SearchTab({ focused, onSelect }: SearchTabProps) {
  const search = useSearchStore();
  const root = useTreeStore((state) => state.root);
  const result = useSearch(root, search.options, search.run, () => fileTabs(useEditorStore.getState().tabs));
  const rows = useMemo(() => resultRows(result.files, search.collapsed), [result.files, search.collapsed]);
  const summary = useMemo(() => resultSummary(result), [result]);

  const openMatch = (key: string, path: string, { line, character, length }: SearchMatch) => {
    useEditorStore.getState().openAt(path, { line, character }, length);
    useSearchStore.setState({ openedKey: key });
  };

  const { files } = result;
  const areAllCollapsed = files.every((file) => search.collapsed.has(file.path));

  return (
    <SearchView
      focused={focused}
      form={{
        options: search.options,
        areDetailsOpen: search.areDetailsOpen,
        activeField: search.activeField,
        onOptions: search.setOptions,
        restored: search.restored,
        onEditField: search.setField,
        onHistoryStep: search.stepHistory,
        onRestored: search.clearRestored,
        onActivateField: search.activateField,
        onToggleDetails: search.toggleDetails,
      }}
      header={{
        summary,
        hasError: result.error !== null,
        hasResults: files.length > 0,
        areAllCollapsed,
        onToggleAll: () => search.setCollapsed(areAllCollapsed ? [] : files.map((file) => file.path)),
      }}
      results={{
        rows,
        openedKey: search.openedKey,
        onToggleFile: search.toggleFile,
        onOpenMatch: openMatch,
        onSelect,
      }}
    />
  );
}
