import type { KeyEvent } from "@opentui/core";
import { isPrimaryKey } from "../shared/primary-modifier";

export type FoldCommand = "fold" | "unfold";

/** With Shift, some terminals report the character that is above the bracket on a US keyboard. */
const COMMANDS: Partial<Record<string, FoldCommand>> = { "[": "fold", "{": "fold", "]": "unfold", "}": "unfold" };
/** On German keyboards for the Mac, Option+5 and Option+6 type the brackets. With Ctrl or Cmd, terminals report the digit. */
const MAC_COMMANDS: typeof COMMANDS = { ...COMMANDS, "5": "fold", "6": "unfold" };

/** The keys of VS Code: Option+Cmd+[ and ] on macOS, where Ctrl also works, and Ctrl+Shift+[ and ] elsewhere. */
export function foldCommandForKey(
  key: Pick<KeyEvent, "name" | "ctrl" | "super" | "shift"> & { meta?: boolean },
  isMac = process.platform === "darwin",
): FoldCommand | null {
  const hasModifiers = isMac ? key.meta && !key.shift : (key.shift || /[{}]/.test(key.name)) && !key.meta;
  return hasModifiers && isPrimaryKey(key, isMac) ? ((isMac ? MAC_COMMANDS : COMMANDS)[key.name] ?? null) : null;
}
