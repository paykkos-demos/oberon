import type { KeyEvent } from "@opentui/core";
import { textCommandForKey } from "../shared/clipboard-keys";
import { isPrimaryKey, isQuitKey } from "../shared/primary-modifier";
import { saveCommandForKey } from "../shared/save-keys";
import { undoStepForKey } from "../shared/undo-keys";
import type { MenuItemId } from "./menu-bar-store";

/** The menu entry a key stands for. `MENUS` names the same keys. */
export function menuItemForKey(
  key: Pick<KeyEvent, "name" | "ctrl" | "super" | "shift"> & { meta?: boolean },
  isMac?: boolean,
): MenuItemId | null {
  if (isQuitKey(key, isMac)) return "exit";
  if (key.name === "o" && !key.shift && isPrimaryKey(key, isMac)) return "open-folder";
  return saveCommandForKey(key, isMac) ?? undoStepForKey(key, isMac) ?? textCommandForKey(key, isMac);
}
