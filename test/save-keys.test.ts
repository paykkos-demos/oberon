import { describe, expect, it } from "bun:test";
import { createSaveAllChord, saveAllKeyName, saveCommandForKey } from "../src/shared/save-keys";

const key = (name: string, modifiers = {}) => ({ name, ctrl: false, super: false, shift: false, meta: false, ...modifiers });

describe("save keys", () => {
  it("has the keys of VS Code on each platform", () => {
    expect(saveCommandForKey(key("s", { super: true }), true)).toBe("save");
    expect(saveCommandForKey(key("s", { ctrl: true }), true)).toBe("save");
    expect(saveCommandForKey(key("s", { super: true, meta: true }), true)).toBe("save-all");
    expect(saveCommandForKey(key("s", { ctrl: true }), false)).toBe("save");
    expect(saveCommandForKey(key("s", { super: true }), false)).toBeNull();
    expect(saveCommandForKey(key("s", { ctrl: true, meta: true }), false)).toBeNull();
    // Save As in VS Code.
    expect(saveCommandForKey(key("s", { ctrl: true, shift: true }), false)).toBeNull();
    expect(saveCommandForKey(key("s"), true)).toBeNull();
  });

  it("names only keys that work", () => {
    expect(saveAllKeyName("darwin", "WezTerm")).toBe("Option+Cmd+S");
    expect(saveAllKeyName("darwin", "iTerm.app")).toBe("Ctrl+Option+S");
    expect(saveAllKeyName("win32")).toBe("Ctrl+K S");
    expect(saveAllKeyName("linux")).toBeUndefined();
  });

  it("saves all with Ctrl+K and S on Windows only", () => {
    const chord = createSaveAllChord(true);
    expect(chord(key("s"))).toBeNull();
    expect(chord(key("k", { ctrl: true }))).toBe("wait");
    expect(chord(key("leftctrl", { ctrl: true }))).toBe("wait");
    expect(chord(key("s"))).toBe("save-all");
    expect(chord(key("s"))).toBeNull();
    chord(key("k", { ctrl: true }));
    expect(chord(key("x"))).toBe("wait");
    expect(chord(key("s"))).toBeNull();
    expect(createSaveAllChord(false)(key("k", { ctrl: true }))).toBeNull();
  });
});
