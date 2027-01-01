import { useContextMenuStore } from "../menus/context-menu-store";
import { clickRow, NO_SELECTION, selectOnly, type ClickModifiers } from "../shared/list-selection";
import { useRenameStore } from "./rename-store";
import { useSelectionStore } from "./selection-store";
import { visiblePaths } from "./tree-keys";
import { useTreeStore } from "./tree-store";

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
  const targets = isSelected ? [...selected] : [path];
  const { root, entries } = useTreeStore.getState();
  // The root is the open folder itself, and everything depends on its path.
  const canRename = targets.length === 1 && targets[0] !== root;
  const isDirectory = entries.some((entry) => entry.path === targets[0] && entry.isDirectory);
  useContextMenuStore.getState().openMenu(targets, { x, y }, {
    hidden: canRename ? [] : ["rename"],
    run: (id) => {
      if (id === "rename") useRenameStore.getState().ask({ path: targets[0], isDirectory });
    },
  });
}
