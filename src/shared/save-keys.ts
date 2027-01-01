import type { KeyEvent } from "@opentui/core";
import { isPrimaryKey, primaryKeyName } from "./primary-modifier";

type Key = Pick<KeyEvent, "name" | "ctrl" | "super" | "shift"> & { meta?: boolean };

export type SaveCommand = "save" | "save-all";

export const isSaveCommand = (id: string | null): id is SaveCommand => id === "save" || id === "save-all";

/** The keys of VS Code: Cmd+S and Option+Cmd+S on macOS, Ctrl+S elsewhere. `isSaveAllChord` has those of Windows for all files. */
export function saveCommandForKey(key: Key, isMac = process.platform === "darwin"): SaveCommand | null {
  if (key.name !== "s" || key.shift || !isPrimaryKey(key, isMac)) return null;
  if (!key.meta) return "save";
  return isMac ? "save-all" : null;
}

/** Undefined on Linux, where VS Code has no key for it. */
export function saveAllKeyName(platform = process.platform, terminal = process.env.TERM_PROGRAM): string | undefined {
  if (platform === "win32") return "Ctrl+K S";
  if (platform !== "darwin") return undefined;
  return primaryKeyName(true, terminal) === "Cmd" ? "Option+Cmd+S" : "Ctrl+Option+S";
}

const MODIFIER = /^(left|right)(ctrl|shift|alt|super|meta|hyper)$/;

/** Ctrl+K and then S, which saves all files on Windows. Returns "wait" for a key that only belongs to the two. */
export function createSaveAllChord(isWindows = process.platform === "win32"): (key: Key) => SaveCommand | "wait" | null {
  let isStarted = false;
  return (key) => {
    if (!isWindows) return null;
    if (isStarted) {
      // Some terminals report Ctrl on its own.
      if (MODIFIER.test(key.name)) return "wait";
      isStarted = false;
      return key.name === "s" && !key.ctrl && !key.shift && !key.meta ? "save-all" : "wait";
    }
    isStarted = key.name === "k" && key.ctrl && !key.shift && !key.meta;
    return isStarted ? "wait" : null;
  };
}
