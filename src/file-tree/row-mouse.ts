import { useContextMenuStore } from "../menus/context-menu-store";
import { clickRow, NO_SELECTION, selectOnly, type ClickModifiers } from "../shared/list-selection";
import { useSelectionStore } from "./selection-store";
import { visiblePaths } from "./tree-keys";

export function handleRowClick(path: string, modifiers: ClickModifiers): void {
  useSelectionStore.setState((state) => clickRow(state, path, modifiers, visiblePaths()));
}

export function handleEmptyClick(): void {
  useSelectionStore.setState(NO_SELECTION);
}

export function openRowContextMenu(path: string, x: number, y: number): void {
  const { selected } = useSelectionStore.getState();
  const isSelected = selected.has(path);
  if (!isSelected) useSelectionStore.setState(selectOnly(path));
  useContextMenuStore.getState().openMenu(isSelected ? [...selected] : [path], { x, y });
}
