import type { KeyEvent } from "@opentui/core";
import { isPrimaryKey, isQuitKey } from "../shared/primary-modifier";
import type { MenuItemId } from "./menu-bar-store";

/** The File menu entry a key stands for. `MENU_ITEMS` names the same keys. */
export function menuItemForKey(
  key: Pick<KeyEvent, "name" | "ctrl" | "super" | "shift">,
  isMac?: boolean,
): MenuItemId | null {
  if (isQuitKey(key, isMac)) return "exit";
  if (key.name === "o" && !key.shift && isPrimaryKey(key, isMac)) return "open-folder";
  return null;
}
