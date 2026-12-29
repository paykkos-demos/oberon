import { useKeyboard } from "@opentui/react";
import { MENU_ITEMS, useMenuBarStore, type MenuItemId } from "../menus/menu-bar-store";
import { handleMenuKey } from "../menus/menu-keys";
import { useViewStore } from "./view-store";

export function useAppKeys(onMenuItem: (id: MenuItemId) => void, onExit: () => void): void {
  useKeyboard((key) => {
    const menu = useMenuBarStore.getState();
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

    if (key.name === "q" && key.ctrl) {
      onExit();
      return;
    }

    const { view, navigate } = useViewStore.getState();
    if (view === "welcome" && (key.name === "return" || key.name === "space")) navigate("code-tree");
  });
}
