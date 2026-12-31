import type { KeyEvent } from "@opentui/core";
import { isPrimaryKey, primaryKeyName } from "./primary-modifier";

const isMacOS = process.platform === "darwin";

/**
 * The keys of VS Code: redo is Shift+Cmd+Z on macOS, and Ctrl+Y or Ctrl+Shift+Z elsewhere. Ctrl+Y also works on macOS, because some
 * terminals cannot tell Ctrl+Shift+Z from Ctrl+Z.
 */
export function undoStepForKey(
  key: Pick<KeyEvent, "name" | "ctrl" | "super" | "shift">,
  isMac?: boolean,
): "undo" | "redo" | null {
  if (key.name === "z" && isPrimaryKey(key, isMac)) return key.shift ? "redo" : "undo";
  return key.name === "y" && key.ctrl && !key.shift ? "redo" : null;
}

export function redoKeyName(isMac = isMacOS, terminal = process.env.TERM_PROGRAM): string {
  const primary = primaryKeyName(isMac, terminal);
  if (!isMac) return `${primary}+Y`;
  return primary === "Cmd" ? "Shift+Cmd+Z" : "Ctrl+Shift+Z";
}
