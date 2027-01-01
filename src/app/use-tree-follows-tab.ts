import { useEffect } from "react";
import { fileOfTab, type EditorTab } from "../editor/editor-tab";
import { useEditorStore } from "../editor/editor-store";
import { useSelectionStore } from "../file-tree/selection-store";
import { useTreeStore } from "../file-tree/tree-store";
import { useLatest } from "../shared/use-latest";

/** Selects the active tab's file in the tree. A file the tree does not show leaves nothing selected. */
export function useTreeFollowsTab(tabs: readonly EditorTab[], activePath: string | null, peekPath: string | null): void {
  // Not the path, which also changes when the file or a folder above it is renamed.
  const tab = tabs.find((each) => each.path === activePath);
  const activeTab = tab?.id ?? activePath;
  const activePathRef = useLatest(tab ? fileOfTab(tab) : activePath);

  useEffect(() => {
    const activePath = activeTab === null ? null : activePathRef.current;
    const isShown = useTreeStore.getState().showFile(activePath, useEditorStore.getState().peekPath !== null);
    const { reveal, clear } = useSelectionStore.getState();
    if (activePath === null) return;
    if (isShown) reveal(activePath);
    else clear();
  }, [activeTab, activePathRef]);

  // Runs after the effect above, which has already closed the folders of a peek tab that is gone.
  useEffect(() => {
    if (peekPath === null) useTreeStore.getState().keepPeekFolders();
  }, [peekPath]);
}
