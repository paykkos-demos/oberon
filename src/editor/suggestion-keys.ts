import type { KeyEvent } from "@opentui/core";
import { isPrimaryKey } from "../shared/primary-modifier";

type Key = Pick<KeyEvent, "name" | "ctrl" | "shift" | "meta" | "super">;

/** The keys of VS Code. macOS can keep Ctrl+Space for itself, so there are others. */
export function isSuggestKey(key: Key, isMac = process.platform === "darwin"): boolean {
  if (key.shift) return false;
  if (key.name === "space") return key.ctrl && !key.meta && !key.super;
  if (key.name === "i") return !key.meta && isPrimaryKey(key, isMac);
  return isMac && key.name === "escape" && key.meta && !key.ctrl;
}

export type ListCommand = "up" | "down" | "pageUp" | "pageDown" | "enter" | "tab" | "close";

const COMMANDS: Partial<Record<string, ListCommand>> = {
  up: "up",
  down: "down",
  pageup: "pageUp",
  pagedown: "pageDown",
  return: "enter",
  linefeed: "enter",
  tab: "tab",
  escape: "close",
};

/** What a key does while the list is open. */
export function listCommandForKey(key: Key): ListCommand | null {
  if (key.ctrl || key.shift || key.meta || key.super) return null;
  return COMMANDS[key.name] ?? null;
}
