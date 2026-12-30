import { useKeyboard } from "@opentui/react";
import { handleTreeKey } from "../file-tree/tree-keys";
import { useContextMenuStore } from "../menus/context-menu-store";
import { useMenuBarStore } from "../menus/menu-bar-store";
import { handleMenuKey } from "../menus/menu-keys";
import { useNavigationStore } from "../navigation/navigation-store";
import { handleSearchKey } from "../search/search-store";
import { handleChangeKey } from "../version-control/change-selection";
import { useFocusStore } from "./focus-store";

export function useCodeTreeKeys(changeOrder: readonly string[]): void {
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
    if (useFocusStore.getState().focused !== "navigation") return;
    const { activeTab } = useNavigationStore.getState();
    const isUsed =
      (activeTab === "files" && handleTreeKey(key)) ||
      (activeTab === "search" && handleSearchKey(key)) ||
      (activeTab === "version-control" && handleChangeKey(key, changeOrder));
    if (isUsed) key.preventDefault();
  });
}
