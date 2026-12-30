import { useKeyboard } from "@opentui/react";
import { handleTreeKey } from "../file-tree/tree-keys";
import { useContextMenuStore } from "../menus/context-menu-store";
import { useMenuBarStore } from "../menus/menu-bar-store";
import { handleMenuKey } from "../menus/menu-keys";
import { useNavigationStore } from "../navigation/navigation-store";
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
    const isTreeInUse =
      useFocusStore.getState().focused === "navigation" && useNavigationStore.getState().activeTab === "files";
    if (isTreeInUse && handleTreeKey(key)) key.preventDefault();
  });
}
