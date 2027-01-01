import { useContextMenuStore } from "../menus/context-menu-store";
import { clickRow, NO_SELECTION, selectOnly, type ClickModifiers } from "../shared/list-selection";
import { useDeleteStore } from "./delete-store";
import { useInfoStore } from "./info-store";
import { useNewItemStore } from "./new-item-store";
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
  const isDirectory = entries.some((entry) => entry.path === targets[0] && entry.isDirectory);
  const hidden: string[] = [];
  if (targets.length !== 1 || !isDirectory) hidden.push("new");
  // The root is the open folder itself, and everything depends on its path.
  if (targets.length !== 1 || targets[0] === root) hidden.push("rename");
  if (targets.length !== 1) hidden.push("info");
  if (targets.includes(root)) hidden.push("delete");
  useContextMenuStore.getState().openMenu(targets, { x, y }, {
    hidden,
    run: (id) => {
      if (id === "rename") useRenameStore.getState().ask({ path: targets[0], isDirectory });
      if (id === "delete") void useDeleteStore.getState().ask(targets, root);
      if (id === "info") void useInfoStore.getState().show(targets[0]);
      if (id === "new-file" || id === "new-folder") {
        useNewItemStore.getState().ask({ folder: targets[0], isDirectory: id === "new-folder" });
      }
    },
  });
}
