import { useEffect } from "react";
import { useEditorStore } from "../editor/editor-store";
import { useSelectionStore } from "../file-tree/selection-store";
import { useTreeStore } from "../file-tree/tree-store";

/** Selects the active tab's file in the tree. A file the tree does not show leaves nothing selected. */
export function useTreeFollowsTab(activePath: string | null, peekPath: string | null): void {
  useEffect(() => {
    const isShown = useTreeStore.getState().showFile(activePath, useEditorStore.getState().peekPath !== null);
    const { reveal, clear } = useSelectionStore.getState();
    if (activePath === null) return;
    if (isShown) reveal(activePath);
    else clear();
  }, [activePath]);

  // Runs after the effect above, which has already closed the folders of a peek tab that is gone.
  useEffect(() => {
    if (peekPath === null) useTreeStore.getState().keepPeekFolders();
  }, [peekPath]);
}
