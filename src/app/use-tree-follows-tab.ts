import { useEffect } from "react";
import { useSelectionStore } from "../file-tree/selection-store";
import { useTreeStore } from "../file-tree/tree-store";

/** Selects the active tab's file in the tree. A file the tree does not show leaves nothing selected. */
export function useTreeFollowsTab(activePath: string | null): void {
  useEffect(() => {
    if (activePath === null) return;
    const { reveal, clear } = useSelectionStore.getState();
    if (useTreeStore.getState().openParents(activePath)) reveal(activePath);
    else clear();
  }, [activePath]);
}
