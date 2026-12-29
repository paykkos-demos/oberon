import { useKeyboard } from "@opentui/react";
import { handleTreeKey } from "../file-tree/tree-keys";
import { useContextMenuStore } from "../menus/context-menu-store";
import { useMenuBarStore } from "../menus/menu-bar-store";
import { handleMenuKey } from "../menus/menu-keys";
import { useFocusStore } from "./focus-store";

export function useCodeTreeKeys(): void {
  useKeyboard((key) => {
    if (useMenuBarStore.getState().open) {
      key.preventDefault();
      return;
    }
    const contextMenu = useContextMenuStore.getState();
    if (contextMenu.open) {
      handleMenuKey(key, contextMenu);
      return;
    }
    if (useFocusStore.getState().focused === "tree" && handleTreeKey(key)) key.preventDefault();
  });
}
