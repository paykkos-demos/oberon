import { describe, expect, it } from "bun:test";
import { textCommandForKey } from "../src/shared/clipboard-keys";

const key = (name: string, held: string[] = []) => ({
  name,
  ctrl: held.includes("ctrl"),
  super: held.includes("super"),
  shift: held.includes("shift"),
  meta: held.includes("meta"),
});

describe("textCommandForKey", () => {
  const commands = { x: "cut", c: "copy", v: "paste", a: "select-all" } as const;

  it("knows the keys of VS Code on every platform, and Ctrl on macOS too", () => {
    for (const [name, command] of Object.entries(commands)) {
      expect(textCommandForKey(key(name, ["super"]), true, false)).toBe(command);
      expect(textCommandForKey(key(name, ["ctrl"]), true, false)).toBe(command);
      expect(textCommandForKey(key(name, ["ctrl"]), false, true)).toBe(command);
      expect(textCommandForKey(key(name, ["ctrl"]), false, false)).toBe(command);
      expect(textCommandForKey(key(name, ["super"]), false, false)).toBeNull();
      expect(textCommandForKey(key(name), false, false)).toBeNull();
      expect(textCommandForKey(key(name, ["ctrl", "shift"]), false, false)).toBeNull();
      // AltGr, which types characters on Windows.
      expect(textCommandForKey(key(name, ["ctrl", "meta"]), false, true)).toBeNull();
    }
  });

  it("knows the older keys where VS Code has them", () => {
    const older = [["delete", "shift"], ["insert", "ctrl"], ["insert", "shift"]];
    const on = (isMac: boolean, isWindows: boolean) =>
      older.map(([name, held]) => textCommandForKey(key(name, [held]), isMac, isWindows));
    expect(on(false, true)).toEqual(["cut", "copy", "paste"]);
    expect(on(false, false)).toEqual([null, null, "paste"]);
    expect(on(true, false)).toEqual([null, null, null]);
  });
});
