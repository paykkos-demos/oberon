import { usePromptStore } from "../agent/prompt-store";
import { useEditorStore } from "../editor/editor-store";
import { NEW_ITEM_FIELD_ID, useNewItemStore } from "../file-tree/new-item-store";
import { RENAME_FIELD_ID, useRenameStore } from "../file-tree/rename-store";
import { isAgentMode, useNavigationStore } from "../navigation/navigation-store";
import { useSearchStore } from "../search/search-store";
import { modalFieldId } from "../shared/modal-store";
import type { HistoryStep } from "../shared/undo-history";
import { COMMIT_FIELD_ID, useCommitStore } from "../version-control/commit-store";
import { useFocusStore } from "./focus-store";

/** The store with the text that undo and redo change. */
function targetStore() {
  if (modalFieldId() === RENAME_FIELD_ID) return useRenameStore;
  if (modalFieldId() === NEW_ITEM_FIELD_ID) return useNewItemStore;
  if (modalFieldId() === COMMIT_FIELD_ID) return useCommitStore;
  const navigation = useNavigationStore.getState();
  if (isAgentMode(navigation)) return usePromptStore;
  const isSearching = useFocusStore.getState().focused === "navigation" && navigation.activeTab === "search";
  return isSearching ? useSearchStore : useEditorStore;
}

/** Undoes or redoes an edit in the text field of a modal, the agent's input, the active search field or the active tab. */
export function stepHistory(step: HistoryStep): void {
  targetStore().getState().stepHistory(step);
}
