import { useKeyboard } from "@opentui/react";
import { MENU_ITEMS, useMenuBarStore, type MenuItemId } from "../menus/menu-bar-store";
import { handleMenuKey } from "../menus/menu-keys";
import { isQuitKey } from "../shared/primary-modifier";
import { useCommandKey } from "../shared/use-command-key";
import { useViewStore } from "./view-store";

export function useAppKeys(onMenuItem: (id: MenuItemId) => void, onExit: () => void): void {
  useCommandKey();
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

    if (isQuitKey(key)) {
      onExit();
      return;
    }

    const { view, navigate } = useViewStore.getState();
    if (view === "welcome" && (key.name === "return" || key.name === "space")) navigate("code-tree");
  });
}
