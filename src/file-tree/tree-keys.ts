import type { KeyEvent } from "@opentui/core";
import { useEditorStore } from "../editor/editor-store";
import { selectionAfterKey } from "../shared/selection-keys";
import { useSelectionStore } from "./selection-store";
import { useTreeStore } from "./tree-store";

export const visiblePaths = () => useTreeStore.getState().entries.map((entry) => entry.path);

function openOrToggle(path: string): void {
  const entry = useTreeStore.getState().entries.find((each) => each.path === path);
  if (entry?.isDirectory) useTreeStore.getState().toggle(path);
  else if (entry) useEditorStore.getState().open(path);
}

export function handleTreeKey(key: KeyEvent): boolean {
  const selection = useSelectionStore.getState();
  if (key.name === "return" || key.name === "linefeed") {
    if (selection.cursor !== null) openOrToggle(selection.cursor);
    return true;
  }
  const next = selectionAfterKey(key, selection, visiblePaths());
  if (next) useSelectionStore.setState(next);
  return next !== null;
}
