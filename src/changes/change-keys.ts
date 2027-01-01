import type { KeyEvent } from "@opentui/core";

const alt = process.platform === "darwin" ? "Option" : "Alt";

/** The keys of VS Code for going from one change to the next. */
export const CHANGE_KEYS = { next: `${alt}+F5`, previous: `Shift+${alt}+F5` };

/** The direction that a key goes to, or null for other keys. */
export function changeDirectionForKey(key: KeyEvent): 1 | -1 | null {
  if (key.name !== "f5" || !(key.meta || key.option) || key.ctrl) return null;
  return key.shift ? -1 : 1;
}
