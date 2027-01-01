import type { KeyEvent } from "@opentui/core";

export type IndentDirection = "in" | "out";

/** Tab and Shift+Tab, as in VS Code. */
export function indentDirectionForKey(key: Pick<KeyEvent, "name" | "ctrl" | "shift" | "meta" | "super">): IndentDirection | null {
  if (key.name !== "tab" || key.ctrl || key.meta || key.super) return null;
  return key.shift ? "out" : "in";
}
