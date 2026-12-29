import { useContextMenuStore } from "../menus/context-menu-store";
import { useSelectionStore } from "./selection-store";
import type { ClickModifiers } from "./TreeRow";
import { useTreeStore } from "./tree-store";

export function handleRowClick(path: string, modifiers: ClickModifiers): void {
  const { toggle, extend, select } = useSelectionStore.getState();
  if (modifiers.ctrl) toggle(path);
  else if (modifiers.shift) extend(path, useTreeStore.getState().entries.map((entry) => entry.path));
  else select(path);
}

export function openRowContextMenu(path: string, x: number, y: number): void {
  const { selectedPaths, select } = useSelectionStore.getState();
  const isSelected = selectedPaths.has(path);
  if (!isSelected) select(path);
  useContextMenuStore.getState().openMenu(isSelected ? [...selectedPaths] : [path], { x, y });
}
