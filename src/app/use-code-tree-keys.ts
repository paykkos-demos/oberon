import { useKeyboard } from "@opentui/react";
import { useModelMenuStore } from "../agent/model-menu-store";
import { handleTreeKey } from "../file-tree/tree-keys";
import { useContextMenuStore } from "../menus/context-menu-store";
import { useMenuBarStore } from "../menus/menu-bar-store";
import { handleMenuKey } from "../menus/menu-keys";
import { useNavigationStore } from "../navigation/navigation-store";
import { handleSearchKey } from "../search/search-store";
import { isModalOpen } from "../shared/modal-store";
import { handleChangeKey } from "../version-control/change-selection";
import { useFocusStore } from "./focus-store";

export function useCodeTreeKeys(changeOrder: readonly string[], onOpenChange: (row: string) => void): void {
  useKeyboard((key) => {
    const openMenu = [useContextMenuStore.getState(), useModelMenuStore.getState()].find((menu) => menu.open);
    if (openMenu) {
      handleMenuKey(key, openMenu);
      return;
    }
    // `useAppKeys` decides about the keys of a modal.
    if (isModalOpen()) return;
    if (useMenuBarStore.getState().open) {
      key.preventDefault();
      return;
    }
    if (useFocusStore.getState().focused !== "navigation") return;
    const { activeTab } = useNavigationStore.getState();
    const isUsed =
      (activeTab === "files" && handleTreeKey(key)) ||
      (activeTab === "search" && handleSearchKey(key)) ||
      (activeTab === "version-control" && handleChangeKey(key, changeOrder, onOpenChange));
    if (isUsed) key.preventDefault();
  });
}
