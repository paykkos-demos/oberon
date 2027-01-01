import type { KeyEvent, MouseEvent } from "@opentui/core";

const isMacOS = process.platform === "darwin";
/** iTerm2 reports Cmd as Alt with the mouse, and keeps clicks with Option to itself. */
const altIsCommand = process.env.TERM_PROGRAM === "iTerm.app" || process.env.LC_TERMINAL === "iTerm2";

/** The main modifier key: Cmd on macOS, Ctrl everywhere else. */
export const primaryName = (isMac = isMacOS) => (isMac ? "Cmd" : "Ctrl");

/**
 * The modifier to name for keys like Cmd+O. Most terminals on macOS keep those to themselves, such as iTerm2, but Ctrl
 * works everywhere. The bundled terminal, WezTerm, passes them on.
 */
export function primaryKeyName(isMac = isMacOS, terminal = process.env.TERM_PROGRAM): string {
  return isMac && terminal === "WezTerm" ? "Cmd" : "Ctrl";
}

let isCommandHeld = false;

/** Mouse events have no field for Cmd, so `useCommandKey` takes it from the keyboard. */
export function setCommandHeld(held: boolean): void {
  isCommandHeld = held;
}

/** Ctrl also counts on macOS, because some terminals there never report Cmd with the mouse. */
export function isPrimaryClick({ ctrl, alt }: MouseEvent["modifiers"], isMac = isMacOS, isITerm = altIsCommand): boolean {
  return ctrl || (isMac && (isCommandHeld || (isITerm && alt)));
}

/** Ctrl also counts on macOS, because terminals there keep most keys with Cmd to themselves. */
export function isPrimaryKey(key: Pick<KeyEvent, "ctrl" | "super">, isMac = isMacOS): boolean {
  return key.ctrl || (isMac && key.super === true);
}

/** Only Cmd counts on macOS, where Ctrl+W deletes a word. Cmd+Q quits there too, if the terminal passes it on. */
export function isQuitKey(key: Pick<KeyEvent, "name" | "ctrl" | "super" | "shift">, isMac = isMacOS): boolean {
  if (key.shift) return false;
  return isMac ? key.super === true && (key.name === "w" || key.name === "q") : key.ctrl && key.name === "w";
}
