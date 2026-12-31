import { afterAll, afterEach, beforeEach, describe, expect, it, spyOn, type Mock } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { act } from "react";
import type { TestRendererSetup } from "@opentui/core/testing";
import { rgbToHex } from "@opentui/core";
import { createRoot } from "@opentui/react";
import { App } from "../src/app/App";
import { useViewStore } from "../src/app/view-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { palette } from "../src/shared/theme";
import { dataFolder } from "../src/shared/data-folder";
import { useErrorStore } from "../src/shared/error-store";
import { addRecentFolder, readRecentFolders } from "../src/welcome/recent-folders";
import { createAppRenderer } from "./utils/app-renderer";
import { fakeCommands } from "./utils/fake-commands";
import { createTempProject } from "./utils/temp-project";

describe("Folders on the welcome screen", () => {
  const [project, other] = [createTempProject(), createTempProject()];
  const isMac = process.platform === "darwin";
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;
  let cwd: Mock<typeof process.cwd>;

  const settle = async () => {
    await Bun.sleep(60);
    await setup.flush();
  };
  const frame = () => setup.captureCharFrame();
  const press = async (key: string, modifiers?: { ctrl?: boolean }) => {
    setup.mockInput.pressKey(key, modifiers);
    await settle();
  };
  const click = async (text: string) => {
    const lines = frame().split("\n");
    const y = lines.findIndex((line) => line.includes(text));
    expect(y).toBeGreaterThanOrEqual(0);
    await setup.mockMouse.click(lines[y].indexOf(text), y);
    await settle();
  };
  const opened = () => (useViewStore.getState().view === "code-tree" ? useTreeStore.getState().root : null);
  const show = async (current: string, height = 30) => {
    cwd.mockReturnValue(current);
    setup = await createAppRenderer({ width: 100, height });
    root = createRoot(setup.renderer);
    act(() => root.render(<App onExit={() => {}} />));
    await settle();
  };

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    fs.rmSync(dataFolder(), { recursive: true, force: true });
    cwd = spyOn(process, "cwd");
    useViewStore.setState({ view: "welcome" });
  });
  afterEach(() => {
    act(() => {
      useErrorStore.getState().closeError();
      root.unmount();
    });
    setup.renderer.destroy();
    cwd.mockRestore();
  });
  afterAll(() => {
    fs.rmSync(dataFolder(), { recursive: true, force: true });
    useTreeStore.getState().openFolder(process.cwd());
  });

  const backgroundOf = (text: string) => {
    const spans = setup.captureSpans().lines.flatMap((line) => line.spans);
    return rgbToHex(spans.find((span) => span.text.includes(text))!.bg).toLowerCase();
  };

  it("selects nothing at first, and waits for a choice", async () => {
    addRecentFolder(other);
    await show(project);
    expect(frame()).toContain(" oberon ");
    await press("RETURN");
    await press(" ");
    await click("Continue");
    expect(opened()).toBeNull();
  });

  it("opens the current folder after it was selected", async () => {
    await show(project);
    expect(frame()).not.toContain("recent folders");
    await click("Current folder");
    expect(opened()).toBeNull();
    expect(backgroundOf("Current folder")).toBe(palette.marked);
    await click("Continue");
    expect(opened()).toBe(project);
    expect(frame()).toContain("b.ts");
    expect(readRecentFolders()).toEqual([project]);
  });

  it("opens a recent folder with the mouse or the keys, and puts it first", async () => {
    addRecentFolder(project);
    addRecentFolder(other);
    await show(os.tmpdir());
    await click(path.basename(project));
    await click("Continue");
    expect(opened()).toBe(project);
    expect(readRecentFolders()).toEqual([project, other]);

    act(() => useViewStore.setState({ view: "welcome" }));
    await settle();
    await press("ARROW_UP");
    await press("RETURN");
    expect(opened()).toBe(other);
  });

  it("starts at the first entry with Down", async () => {
    await show(project);
    await press("ARROW_DOWN");
    await press(" ");
    expect(opened()).toBe(project);
  });

  it("warns about the home folder on macOS only", async () => {
    await show(os.homedir());
    expect(frame().includes("macOS may ask")).toBe(isMac);
  });

  it("selects the folder from the system's dialog, and keeps the selection when that is cancelled", async () => {
    await show(project);
    await click("Current folder");
    let commands = fakeCommands(["osascript", "zenity"], "exit 1");
    await click("Choose folder");
    await Bun.sleep(150);
    commands.restore();
    expect(backgroundOf("Current folder")).toBe(palette.marked);

    // The dialog of macOS ends the path with a slash.
    commands = fakeCommands(["osascript", "zenity"], `echo "${other}/"`);
    await press("o", { ctrl: true });
    for (let i = 0; i < 50 && backgroundOf("Choose folder") !== palette.marked; i++) {
      await Bun.sleep(20);
      await settle();
    }
    commands.restore();
    expect(backgroundOf("Choose folder")).toBe(palette.marked);
    expect(opened()).toBeNull();
    await press("RETURN");
    expect(opened()).toBe(other);
    expect(readRecentFolders()).toEqual([other]);
  });

  it("explains why a folder cannot be opened, and stays", async () => {
    addRecentFolder(path.join(project, "gone"));
    await show(project);
    await click("gone");
    await click("Continue");
    expect(opened()).toBeNull();
    expect(frame()).toContain("does not exist");
    await press("ARROW_DOWN");
    await press("RETURN");
    await click("OK");
    await click("Current folder");
    await click("Continue");
    expect(opened()).toBe(project);
  });

  it("shows as many recent folders as fit, up to five", async () => {
    for (let i = 0; i < 10; i++) addRecentFolder(path.join(project, `folder-${i}`));
    await show(project, 30);
    const count = () => frame().split("\n").filter((line) => line.includes(" folder-")).length;
    for (const [height, shown] of [[30, 5], [14, 2], [12, 0], [5, 0]]) {
      setup.resize(100, height);
      await settle();
      expect(count()).toBe(shown);
      for (const text of ["Current folder", "Choose folder", "│   Continue   │", "╰──────────────╯"]) expect(frame()).toContain(text);
    }
  });
});
