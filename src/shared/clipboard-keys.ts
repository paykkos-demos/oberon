import type { KeyEvent } from "@opentui/core";
import { isPrimaryKey } from "./primary-modifier";

export type TextCommand = "cut" | "copy" | "paste" | "select-all";

const COMMANDS: Record<string, TextCommand> = { x: "cut", c: "copy", v: "paste", a: "select-all" };

/** The keys of VS Code, with the older ones that it also has on Windows, and in part on Linux. */
export function textCommandForKey(
  key: Pick<KeyEvent, "name" | "ctrl" | "super" | "shift"> & { meta?: boolean },
  isMac = process.platform === "darwin",
  isWindows = process.platform === "win32",
): TextCommand | null {
  if (key.meta) return null;
  if (isPrimaryKey(key, isMac)) {
    if (key.shift) return null;
    if (key.name === "insert") return isWindows ? "copy" : null;
    return COMMANDS[key.name] ?? null;
  }
  if (!key.shift) return null;
  if (key.name === "delete") return isWindows ? "cut" : null;
  return key.name === "insert" && !isMac ? "paste" : null;
}
