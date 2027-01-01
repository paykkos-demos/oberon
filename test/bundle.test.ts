import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { onlyArchitecture } from "../scripts/archives";
import { layoutFor } from "../scripts/layout";
import { MAC_PATCH, macPlatforms, patchedProgram, POINTER_PATCH, UNSAVED_PATCH, vmPlatforms } from "../scripts/patched-wezterm";
import { targets } from "../scripts/targets";
import { findOwnTerminal, moveToOwnTerminal } from "../src/app/own-terminal";
import { findBundledServer } from "../src/language/server-path";
import { palette } from "../src/shared/theme";

describe("App with its own terminal", () => {
  let dist: string;

  beforeEach(() => {
    dist = fs.mkdtempSync(path.join(os.tmpdir(), "oberon-dist-"));
  });

  afterEach(() => {
    fs.rmSync(dist, { recursive: true, force: true });
  });

  it.each(["macos-arm64", "linux-x64"])("is found where the build puts it: %s", (name) => {
    const layout = layoutFor(targets.find((target) => target.name === name)!, dist);
    const folder = path.dirname(layout.program);
    expect(findOwnTerminal(folder)).toBeUndefined();

    for (const file of [path.join(layout.terminal, "wezterm-gui"), layout.settings]) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, "");
    }
    const found = findOwnTerminal(folder)!;
    expect(found.program).toBe(path.join(layout.terminal, "wezterm-gui"));
    expect(path.resolve(found.settings)).toBe(layout.settings);
  });

  it.each(["macos-arm64", "linux-x64"])("finds the TypeScript server where the build puts it: %s", (name) => {
    const layout = layoutFor(targets.find((target) => target.name === name)!, dist);
    const folder = path.dirname(layout.program);
    expect(findBundledServer(folder)).toBeUndefined();
    fs.mkdirSync(layout.typescript, { recursive: true });
    fs.writeFileSync(path.join(layout.typescript, process.platform === "win32" ? "tsc.exe" : "tsc"), "");
    expect(path.dirname(path.resolve(findBundledServer(folder)!))).toBe(layout.typescript);
  });

  it("is not started when running from source", () => {
    expect(moveToOwnTerminal()).toBeUndefined();
  });

  it("has Oberon's background color", () => {
    const settings = fs.readFileSync(path.join(import.meta.dir, "../assets/wezterm.lua"), "utf8");
    expect(settings).toContain(`background = '${palette.background}'`);
  });

  it("reports Shift, Ctrl and Cmd on their own on macOS, where WezTerm does not", () => {
    const settings = fs.readFileSync(path.join(import.meta.dir, "../assets/wezterm.lua"), "utf8");
    expect(settings).toContain("wezterm.on('update-status'");
    expect(settings).toContain("name = 'SHIFT', press = '\\x1b[57441;2u', release = '\\x1b[57441;1:3u'");
    expect(settings).toContain("name = 'CTRL', press = '\\x1b[57442;5u', release = '\\x1b[57442;1:3u'");
    expect(settings).toContain("name = 'SUPER', press = '\\x1b[57444;9u', release = '\\x1b[57444;1:3u'");
    expect(settings).toContain("{ key = 'w', mods = 'CMD', action = act.SendString '\\x1b[119;9u' }");
    expect(settings).toContain("{ key = 'o', mods = 'CMD', action = act.SendString '\\x1b[111;9u' }");
    for (const [key, code] of [["q", 113], ["s", 115], ["x", 120], ["c", 99], ["a", 97]]) {
      expect(settings).toContain(`{ key = '${key}', mods = 'CMD', action = act.SendString '\\x1b[${code};9u' }`);
    }
    expect(settings).toContain("{ key = 'phys:S', mods = 'CMD|OPT', action = act.SendString '\\x1b[115;11u' }");
    expect(settings).toContain("{ key = 'z', mods = 'CMD', action = act.SendString '\\x1b[122;9u' }");
    expect(settings).toContain("{ key = 'z', mods = 'CMD|SHIFT', action = act.SendString '\\x1b[122;10u' }");
  });

  it("leaves underlining links to Oberon", () => {
    const settings = fs.readFileSync(path.join(import.meta.dir, "../assets/wezterm.lua"), "utf8");
    expect(settings).toContain("config.hyperlink_rules = {}");
  });

  it("zooms in on every keyboard layout, without resizing the window", () => {
    const settings = fs.readFileSync(path.join(import.meta.dir, "../assets/wezterm.lua"), "utf8");
    for (const keys of ["key = '=', mods = primary,", "key = '+', mods = primary,", "key = '+', mods = primary .. '|SHIFT',"]) {
      expect(settings).toContain(`{ ${keys} action = act.IncreaseFontSize }`);
    }
    expect(settings).toContain("config.adjust_window_size_when_changing_font_size = false");
  });
});

describe("onlyArchitecture", () => {
  it("cuts one part out of a universal program, and leaves others alone", () => {
    const program = new Uint8Array(60);
    const data = new DataView(program.buffer);
    data.setUint32(0, 0xcafebabe);
    data.setUint32(4, 2);
    [0x01000007, 0x0100000c].forEach((cpu, i) => {
      data.setUint32(8 + i * 20, cpu);
      data.setUint32(16 + i * 20, 50 + i * 4);
      data.setUint32(20 + i * 20, 4);
      program.fill(i + 1, 50 + i * 4, 54 + i * 4);
    });
    expect([...onlyArchitecture(program, "x64")]).toEqual([1, 1, 1, 1]);
    expect([...onlyArchitecture(program, "arm64")]).toEqual([2, 2, 2, 2]);
    const single = new Uint8Array([0xcf, 0xfa, 0xed, 0xfe]);
    expect(onlyArchitecture(single, "arm64")).toBe(single);
  });

  it("patches the terminal to know the pointer names of OpenTUI and iTerm2", () => {
    const patch = fs.readFileSync(POINTER_PATCH, "utf8");
    for (const names of ['"pointer" | "hand" | "hand1" | "hand2"', '"text" | "xterm"', '"ew-resize"', '"sb_h_double_arrow"', '"ns-resize"', '"sb_v_double_arrow"']) {
      expect(patch).toContain(names);
    }
  });

  it("knows where the patched terminal of every app belongs", () => {
    const names = new Set(targets.map(({ wezterm }) => wezterm));
    expect([...names].sort()).toEqual([...macPlatforms, ...vmPlatforms].sort());
    const folderOf = (name: (typeof macPlatforms | typeof vmPlatforms)[number]) =>
      path.basename(path.dirname(path.dirname(patchedProgram(name))));
    for (const name of names) expect(folderOf(name)).toMatch(/^[0-9a-f]{12}$/);
    // The virtual machine writes all of its results to one folder. The Mac has a patch of its own.
    expect(new Set(vmPlatforms.map(folderOf)).size).toBe(1);
    expect(folderOf("macos-arm64")).not.toBe(folderOf("windows"));
  });

  it("patches the terminal to read the variable about unsaved files", () => {
    const signal = fs.readFileSync(path.join(import.meta.dir, "../src/app/use-unsaved-signal.ts"), "utf8");
    const name = /SetUserVar=(\w+)=/.exec(signal)?.[1];
    expect(name).toBeDefined();
    expect(fs.readFileSync(UNSAVED_PATCH, "utf8")).toContain(`const VARIABLE: &str = "${name}";`);
  });

  it("leaves no way to open tabs or windows of the terminal in the menus of macOS", () => {
    const patch = fs.readFileSync(MAC_PATCH, "utf8");
    const entries = [...patch.matchAll(/^\+.*MenuItem::new_with\(\s*(?:\n\+\s*)?&?(?:format!\()?"([^"]+)"/gm)].map(([, title]) => title);
    expect(entries).toEqual(["About {NAME}", "Hide {NAME}", "Hide Others", "Show All", "Quit {NAME}"]);
    expect(patch).toMatch(/^-.*sel!\(applicationDockMenu:\)/m);
    expect(patch).toMatch(/^-.*sel!\(application:openFile:\)/m);
  });
});
