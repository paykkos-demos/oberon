import { reloadTabs } from "../editor/reload-tabs";
import { useTreeStore } from "../file-tree/tree-store";
import { stopLanguageServer } from "../language/shared-server";
import { useSearchStore } from "../search/search-store";

/**
 * For after git has changed the files of the folder. Everything that shows files has to follow at once, without waiting for the watchers.
 * The git status follows by itself.
 */
export function followBranch(): void {
  useTreeStore.getState().refresh();
  reloadTabs();
  stopLanguageServer();
  if (useSearchStore.getState().options.query !== "") useSearchStore.getState().searchAgain();
}
