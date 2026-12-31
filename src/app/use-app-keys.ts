import { useKeyboard } from "@opentui/react";
import { useModelMenuStore } from "../agent/model-menu-store";
import { useContextMenuStore } from "../menus/context-menu-store";
import { MENU_ITEMS, useMenuBarStore, type MenuItemId } from "../menus/menu-bar-store";
import { handleMenuKey } from "../menus/menu-keys";
import { menuItemForKey } from "../menus/menu-shortcuts";
import { isModalOpen } from "../shared/modal-store";
import { useCommandKey } from "../shared/use-command-key";
import { useViewStore } from "./view-store";

export function useAppKeys(onMenuItem: (id: MenuItemId) => void): void {
  useCommandKey();
  useKeyboard((key) => {
    const { view, navigate } = useViewStore.getState();
    const menu = useMenuBarStore.getState();
    const shortcut = menuItemForKey(key);
    // The welcome screen has no File menu, but quitting works everywhere.
    const isBlocked = isModalOpen() || useContextMenuStore.getState().open || useModelMenuStore.getState().open;
    if (shortcut === "exit" || (shortcut && view === "code-tree" && !isBlocked)) {
      key.preventDefault();
      menu.closeMenu();
      onMenuItem(shortcut);
      return;
    }

    if (isModalOpen()) {
      key.preventDefault();
      return;
    }

    if (menu.open) {
      handleMenuKey(key, {
        ...menu,
        activate: () => {
          const item = MENU_ITEMS[menu.highlightedIndex];
          menu.closeMenu();
          if (item) onMenuItem(item.id);
        },
      });
      return;
    }

    if (view === "welcome" && (key.name === "return" || key.name === "space")) navigate("code-tree");
  });
}
