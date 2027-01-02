import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { rgbToHex } from "@opentui/core";
import type { TestRendererSetup } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { App } from "../src/app/App";
import { useFocusStore } from "../src/app/focus-store";
import { requestExit } from "../src/app/leave-files";
import { openFolderFromPicker } from "../src/app/open-folder";
import { useViewStore } from "../src/app/view-store";
import { useConflictStore } from "../src/editor/conflict-store";
import { useEditorStore } from "../src/editor/editor-store";
import { isUnsaved } from "../src/editor/editor-tab";
import { useUnsavedStore } from "../src/editor/unsaved-store";
import { useRenameStore } from "../src/file-tree/rename-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { useNavigationStore } from "../src/navigation/navigation-store";
import { useErrorStore } from "../src/shared/error-store";
import { palette } from "../src/shared/theme";
import { TOOLTIP_DELAY_MS } from "../src/shared/use-tooltip";
import { createAppRenderer } from "./utils/app-renderer";
import { fakeCommands } from "./utils/fake-commands";
import { createTempProject } from "./utils/temp-project";

const [CTRL_S, CTRL_Z, ENTER, ESCAPE] = ["\x13", "\x1a", "\r", "\x1b"];
const QUIT = process.platform === "darwin" ? "\x1b[119;9u" : "\x17";

describe("Saving", () => {
  let project: string;
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;
  let exits: number;

  const at = (name: string) => path.join(project, name);
  const read = (name: string) => fs.readFileSync(at(name), "utf8");
  const editor = () => useEditorStore.getState();
  const settle = async (ms = 90) => {
    await Bun.sleep(ms);
    await setup.flush();
  };
  const run = async (action: () => void) => {
    act(action);
    await settle();
  };
  const send = async (...keys: string[]) => {
    for (const key of keys) {
      setup.renderer.stdin.emit("data", Buffer.from(key));
      await settle();
    }
  };
  const frame = () => setup.captureCharFrame();
  const words = () => frame().replace(/[│\s]+/g, " ");
  const find = (text: string) => {
    const lines = frame().split("\n");
    const y = lines.findLastIndex((line) => line.includes(text));
    expect([text, y >= 0]).toEqual([text, true]);
    return { x: lines[y].lastIndexOf(text), y };
  };
  const click = async (text: string) => {
    const { x, y } = find(text);
    await setup.mockMouse.click(x, y);
    await settle();
  };
  const unsaved = () => editor().tabs.filter(isUnsaved).map((tab) => tab.name);
  const openAndType = async (name: string, text = "X") => {
    await run(() => {
      editor().open(at(name));
      useFocusStore.setState({ focused: "editor" });
    });
    await send(text);
  };
  /** The row with the tab. The one of the tree has space before the icon. */
  const tabRow = () => frame().split("\n").find((line) => /│ \S\S b\.ts/.test(line))!;

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    exits = 0;
    project = createTempProject();
    editor().closeAll();
    useTreeStore.getState().openFolder(project);
    useNavigationStore.setState({ activeTab: "files", lastTab: "files" });
    useFocusStore.setState({ focused: "editor" });
    useViewStore.setState({ view: "code-tree" });
    setup = await createAppRenderer({ width: 110, height: 32, exitOnCtrlC: false });
    root = createRoot(setup.renderer);
    await run(() => root.render(<App onExit={() => exits++} />));
  });
  afterEach(() => {
    act(() => {
      useUnsavedStore.getState().close();
      useConflictStore.getState().close();
      useErrorStore.getState().closeError();
      useRenameStore.getState().close();
      editor().closeAll();
      root.unmount();
    });
    setup.renderer.destroy();
    fs.rmSync(project, { recursive: true });
  });
  afterAll(() => useTreeStore.getState().openFolder(process.cwd()));

  it("shows a dot until the file is saved with the key", async () => {
    await openAndType("b.ts");
    expect(tabRow()).toContain("●");
    await send(CTRL_S);
    expect(read("b.ts")).toBe("Xconst b = 1;\n");
    expect(tabRow()).not.toContain("●");
    await send("Y", CTRL_Z);
    // Undo stops at the saved text, although both letters are one word.
    expect(editor().tabs[0].content).toBe("Xconst b = 1;\n");
    expect(unsaved()).toEqual([]);
    await send(CTRL_Z);
    expect(tabRow()).toContain("●");
  });

  it("clears the dot when undo is back at the text of the file", async () => {
    await openAndType("b.ts");
    expect(unsaved()).toEqual(["b.ts"]);
    await send(CTRL_Z);
    expect(unsaved()).toEqual([]);
    expect(tabRow()).not.toContain("●");
  });

  it("shows × instead of the dot only under the pointer", async () => {
    await openAndType("b.ts");
    const dot = find("●");
    await setup.mockMouse.moveTo(dot.x - 4, dot.y);
    await settle();
    expect(tabRow()).toContain("●");
    await setup.mockMouse.moveTo(dot.x, dot.y);
    await settle();
    expect(tabRow()).toContain("×");
    expect(tabRow()).not.toContain("●");
  });

  it("always shows × on a saved tab, with a tooltip over the code", async () => {
    await run(() => [at("README.md"), at("b.ts")].forEach(editor().open));
    await settle();
    await setup.mockMouse.moveTo(1, 1);
    await settle();
    expect(tabRow().match(/×/g)).toHaveLength(2);
    const close = find("×");
    await setup.mockMouse.moveTo(close.x, close.y);
    await settle(TOOLTIP_DELAY_MS + 100);
    expect(frame()).toContain("│ Close │");
    await setup.mockMouse.click(close.x, close.y);
    await settle();
    expect(frame()).not.toContain("│ Close │");
    expect(editor().tabs).toHaveLength(1);
  });

  it("shows the git status on the tab, with its color", async () => {
    await run(() => editor().open(at("b.ts")));
    await settle(400);
    expect(tabRow()).toMatch(/b\.ts U/);
    const span = setup.captureSpans().lines.flatMap((line) => line.spans).find(({ text }) => text.trim() === "U")!;
    expect(rgbToHex(span.fg).toLowerCase()).toBe(palette.gitAdded);
  });

  it("colors the file in the tree once its change is saved, and the folders above it", async () => {
    const git = (...args: string[]) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: project });
    git("add", "-A");
    git("commit", "-qm", "all");
    const treeSpan = (text: string) => setup.captureSpans().lines.flatMap((line) => line.spans.slice(0, 12)).find((span) => span.text.trim() === text)!;
    const colorOf = (text: string) => rgbToHex(treeSpan(text).fg).toLowerCase();
    await openAndType("alpha/one.ts");
    await settle(1300);
    // git does not know the unsaved text yet.
    expect(frame()).not.toContain("one.ts M");
    await send(CTRL_S);
    await settle(1300);
    expect(frame()).toMatch(/▾ .. alpha +[│█▀▄▐]/);
    expect(colorOf("alpha")).toBe(palette.gitModified);
    // Also in the selected row of the active tab.
    expect(frame().match(/one\.ts M/g)).toHaveLength(2);
    expect(colorOf("one.ts")).toBe(palette.gitModified);
    expect(colorOf("b.ts")).toBe(palette.text);
  });

  it("saves one file or all from the File menu", async () => {
    await openAndType("b.ts");
    await openAndType("README.md");
    await click("File");
    await click("Save  ");
    expect(unsaved()).toEqual(["b.ts"]);
    await openAndType("README.md");
    await click("File");
    await click("Save All");
    expect(unsaved()).toEqual([]);
    expect(read("b.ts")).toStartWith("Xconst");
  });

  it("asks before it replaces what another program wrote", async () => {
    await openAndType("b.ts");
    fs.writeFileSync(at("b.ts"), "theirs");
    await send(CTRL_S);
    expect(words()).toContain("changed by another program");
    await send(CTRL_S);
    await click("Abort");
    // Abort is preselected.
    for (const key of [ENTER, ESCAPE]) {
      await send(CTRL_S);
      expect(useConflictStore.getState().paths).toEqual([at("b.ts")]);
      await send(key);
      expect(useConflictStore.getState().paths).toEqual([]);
    }
    expect(read("b.ts")).toBe("theirs");
    expect(unsaved()).toEqual(["b.ts"]);
    await send(CTRL_S);
    await click("Overwrite");
    expect(read("b.ts")).toBe("Xconst b = 1;\n");
    expect(unsaved()).toEqual([]);
    expect(useConflictStore.getState().paths).toEqual([]);
  });

  it("keeps the text and the dot if saving fails, and says why", async () => {
    fs.writeFileSync(at("latin.txt"), Buffer.from([0x67, 0x72, 0xfc, 0x6e]));
    await openAndType("latin.txt");
    await send(CTRL_S);
    expect(words()).toContain("latin.txt: This file is not UTF-8 text");
    await click("OK");
    expect(unsaved()).toEqual(["latin.txt"]);
    expect(fs.readFileSync(at("latin.txt"))).toEqual(Buffer.from([0x67, 0x72, 0xfc, 0x6e]));
  });

  it("does not save with the key while a modal has the keys", async () => {
    await openAndType("b.ts");
    await run(() => useRenameStore.getState().ask({ path: at("b.ts"), isDirectory: false }));
    await send(CTRL_S);
    expect(unsaved()).toEqual(["b.ts"]);
  });

  it("quits at once if everything is saved", async () => {
    await openAndType("b.ts");
    await send(CTRL_S, QUIT);
    expect(exits).toBe(1);
  });

  it("lists the unsaved files before it quits, and stays on Abort", async () => {
    await openAndType("b.ts");
    await openAndType("alpha/one.ts");
    await run(() => editor().open(at("README.md")));
    await send(QUIT);
    expect(words()).toContain("2 files have unsaved changes");
    for (const row of ["b.ts", path.join("alpha", "one.ts")]) expect(useUnsavedStore.getState().question?.paths).toContain(at(row));
    expect(frame()).toContain(path.join("alpha", "one.ts"));
    // Neither another try nor a signal answers the question.
    await send(QUIT);
    await run(() => requestExit(() => exits++));
    expect(exits).toBe(0);
    await click("Abort");
    expect(frame()).not.toContain("unsaved changes");
    expect([exits, unsaved().length]).toEqual([0, 2]);
    await send(QUIT, ESCAPE);
    expect([useUnsavedStore.getState().question, exits]).toEqual([null, 0]);
    // Save all is preselected.
    await send(QUIT, ENTER);
    expect([exits, unsaved()]).toEqual([1, []]);
  });

  it("quits after saving all, or without saving", async () => {
    await openAndType("b.ts");
    await openAndType("README.md");
    await send(QUIT);
    await click("Save all");
    expect([exits, unsaved().length, read("b.ts")]).toEqual([1, 0, "Xconst b = 1;\n"]);
    await openAndType("b.ts");
    await click("File");
    await click("Exit");
    await click("Don't save");
    expect([exits, read("b.ts")]).toEqual([2, "Xconst b = 1;\n"]);
  });

  it("does not quit if some files could not be saved", async () => {
    await openAndType("b.ts");
    await openAndType("README.md");
    fs.writeFileSync(at("b.ts"), "theirs");
    await send(QUIT);
    await click("Save all");
    expect(exits).toBe(0);
    expect(words()).toContain("1 file has unsaved changes");
    expect(words()).toContain("b.ts: Another program has changed this file.");
    expect([read("b.ts"), read("README.md")[0]]).toEqual(["theirs", "X"]);
  });

  it("scrolls a long list, also in a low window", async () => {
    await run(() => {
      for (let i = 10; i < 60; i++) fs.writeFileSync(at(`file${i}.txt`), "");
      for (let i = 10; i < 60; i++) {
        editor().open(at(`file${i}.txt`));
        editor().setContent(at(`file${i}.txt`), "x", { before: { row: 0, col: 0 }, after: { row: 0, col: 1 }, index: 1 });
      }
    });
    setup.resize(60, 18);
    await settle(200);
    await send(QUIT);
    await settle(150);
    for (const text of ["50 files have", "file10.txt", "Save all", "Don't save", "Abort"]) expect(frame()).toContain(text);
    const { x, y } = find("file10.txt");
    for (let i = 0; i < 70; i++) await setup.mockMouse.scroll(x, y, "down");
    await settle(200);
    expect(frame()).toContain("file59.txt");
  });

  it("asks before a tab with unsaved changes closes", async () => {
    await openAndType("b.ts");
    await click("●");
    expect(words()).toContain("1 file has unsaved changes");
    await click("Abort");
    expect(editor().tabs).toHaveLength(1);
    await click("●");
    await click("Don't save");
    expect(editor().tabs).toHaveLength(0);
    expect(read("b.ts")).toBe("const b = 1;\n");
  });

  it("asks before another folder opens", async () => {
    const other = createTempProject();
    const { restore } = fakeCommands(["osascript", "zenity"], `echo "${other}"`);
    try {
      await openAndType("b.ts");
      await openFolderFromPicker();
      await settle();
      expect(words()).toContain("1 file has unsaved changes");
      expect(useTreeStore.getState().root).toBe(project);
      await click("Save ");
      expect(useTreeStore.getState().root).toBe(other);
      expect(read("b.ts")).toStartWith("X");
    } finally {
      restore();
      act(() => useTreeStore.getState().openFolder(project));
      fs.rmSync(other, { recursive: true });
    }
  });
});
