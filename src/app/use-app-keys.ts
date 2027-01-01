import { useKeyboard } from "@opentui/react";
import { useModelMenuStore } from "../agent/model-menu-store";
import { useContextMenuStore } from "../menus/context-menu-store";
import { MENUS, useMenuBarStore, type MenuItemId } from "../menus/menu-bar-store";
import { handleMenuKey } from "../menus/menu-keys";
import { menuItemForKey } from "../menus/menu-shortcuts";
import { isSaveCommand, createSaveAllChord } from "../shared/save-keys";
import { isModalOpen, modalFieldId } from "../shared/modal-store";
import { useCommandKey } from "../shared/use-command-key";
import { useViewStore } from "./view-store";

const saveAllChord = createSaveAllChord();

export function useAppKeys(onMenuItem: (id: MenuItemId) => boolean): void {
  useCommandKey();
  useKeyboard((key) => {
    const { view } = useViewStore.getState();
    const menu = useMenuBarStore.getState();
    const isMenuOpen = useContextMenuStore.getState().open || useModelMenuStore.getState().open;
    const chord = view === "code-tree" && !isMenuOpen && !isModalOpen() ? saveAllChord(key) : null;
    if (chord === "wait") {
      key.preventDefault();
      return;
    }
    const shortcut = chord ?? menuItemForKey(key);
    // The text field of a modal keeps the keys that change its text.
    const isForField = modalFieldId() !== null && shortcut !== "open-folder" && !isSaveCommand(shortcut);
    const isBlocked = isMenuOpen || (isModalOpen() && !isForField);
    // The welcome screen has no menus, but quitting works everywhere.
    if (shortcut === "exit" || (shortcut && view === "code-tree" && !isBlocked)) {
      // Such as Ctrl+A, which selects all rows while the file tree has the focus.
      if (onMenuItem(shortcut)) {
        key.preventDefault();
        menu.closeMenu();
        return;
      }
    }

    if (isModalOpen()) {
      if (modalFieldId() === null || shortcut) key.preventDefault();
      return;
    }

    if (menu.open) {
      if (key.name === "left" || key.name === "right") menu.openNextMenu(key.name === "left" ? -1 : 1);
      handleMenuKey(key, {
        ...menu,
        activate: () => {
          const item = MENUS[menu.activeMenu][menu.highlightedIndex];
          menu.closeMenu();
          if (item) onMenuItem(item.id);
        },
      });
    }
  });
}
