import type { KeyEvent } from "@opentui/core";

export interface MenuActions {
  moveHighlight: (delta: number) => void;
  activate: () => void;
  closeMenu: () => void;
  /** Only menus with submenus have these. */
  enterSubmenu?: () => void;
  leaveSubmenu?: () => void;
}

export function handleMenuKey(key: KeyEvent, menu: MenuActions): void {
  switch (key.name) {
    case "up":
      menu.moveHighlight(-1);
      break;
    case "down":
      menu.moveHighlight(1);
      break;
    case "right":
      menu.enterSubmenu?.();
      break;
    case "left":
      menu.leaveSubmenu?.();
      break;
    case "return":
    case "linefeed":
      menu.activate();
      break;
    case "escape":
      menu.closeMenu();
      break;
  }
  key.preventDefault();
}
