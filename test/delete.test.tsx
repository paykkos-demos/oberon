import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { act } from "react";
import { MouseButtons, type MouseButton, type TestRendererSetup } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { App } from "../src/app/App";
import { useFocusStore } from "../src/app/focus-store";
import { useViewStore } from "../src/app/view-store";
import { useEditorStore } from "../src/editor/editor-store";
import { useDeleteStore } from "../src/file-tree/delete-store";
import { useSelectionStore } from "../src/file-tree/selection-store";
import { setTrash } from "../src/file-tree/trash";
import { useTreeStore } from "../src/file-tree/tree-store";
import { useContextMenuStore } from "../src/menus/context-menu-store";
import { useNavigationStore } from "../src/navigation/navigation-store";
import { memoryClipboard, setClipboard } from "../src/shared/clipboard";
import { createAppRenderer } from "./utils/app-renderer";
import { createTempProject } from "./utils/temp-project";

const [ENTER, ESCAPE] = ["\r", "\x1b"];

describe("Delete", () => {
  let project: string;
  /** Stands in for the trash of the system. */
  let bin: string;
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  const at = (name: string) => path.join(project, name);
  const settle = async (ms = 60) => {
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
      await settle(90);
    }
  };
  const frame = () => setup.captureCharFrame();
  /** The last place of a text. The menus are left of the editor, whose empty state has no such texts. */
  const find = (text: string) => {
    const lines = frame().split("\n");
    const y = lines.findLastIndex((line) => line.includes(text));
    expect([text, y >= 0]).toEqual([text, true]);
    const x = lines[y].lastIndexOf(text);
    // The frame of a menu is only there to find the text.
    return { x: text.startsWith("│ ") ? x + 2 : x, y };
  };
  const click = async (text: string, button: MouseButton = MouseButtons.LEFT) => {
    const { x, y } = find(text);
    await setup.mockMouse.click(x, y, button);
    await settle();
  };
  const deletion = () => useDeleteStore.getState();
  const menuIds = () => useContextMenuStore.getState().items.map((item) => item.id);
  const select = (...names: string[]) =>
    run(() => useSelectionStore.setState({ selected: new Set(names.map(at)), cursor: at(names[0]), anchor: at(names[0]) }));
  const startDelete = async (row: string) => {
    await click(row, MouseButtons.RIGHT);
    await click("Delete");
    for (let i = 0; i < 40 && !deletion().isListed; i++) await settle();
    await settle();
  };
  const confirm = async () => {
    await click("Delete ");
    for (let i = 0; i < 40 && deletion().isDeleting; i++) await settle();
    await settle();
  };
  const tree = () => useTreeStore.getState();
  const editor = () => useEditorStore.getState();

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    setClipboard(memoryClipboard());
    project = createTempProject();
    bin = fs.mkdtempSync(path.join(os.tmpdir(), "oberon-bin-"));
    setTrash((paths) => {
      for (const file of paths) fs.renameSync(file, path.join(bin, path.basename(file)));
      return Promise.resolve(null);
    });
    editor().closeAll();
    deletion().close();
    tree().openFolder(project);
    useSelectionStore.setState({ selected: new Set(), cursor: null, anchor: null });
    useNavigationStore.setState({ activeTab: "files", lastTab: "files" });
    useFocusStore.setState({ focused: "navigation" });
    useViewStore.setState({ view: "code-tree" });
    setup = await createAppRenderer({ width: 110, height: 30, exitOnCtrlC: false });
    root = createRoot(setup.renderer);
    await run(() => root.render(<App onExit={() => {}} />));
  });
  afterEach(() => {
    act(() => {
      useContextMenuStore.getState().closeMenu();
      deletion().close();
      root.unmount();
    });
    setup.renderer.destroy();
    tree().openFolder(process.cwd());
    fs.rmSync(project, { recursive: true });
    fs.rmSync(bin, { recursive: true });
    setTrash(() => Promise.resolve("No trash"));
  });
  afterAll(() => editor().closeAll());

  it("lists everything in several items, and moves them to the trash", async () => {
    await run(() => tree().toggle(at("alpha")));
    // What is in a selected folder goes with it, so it counts once.
    await select("alpha", "alpha/one.ts", "b.ts");
    await startDelete("b.ts");
    expect(deletion().targets).toEqual([at("alpha"), at("b.ts")]);
    expect(deletion().rows).toEqual(["alpha/", "alpha/inner/", "alpha/inner/deep.ts", "alpha/one.ts", "b.ts"]);
    for (const row of deletion().rows) expect(frame()).toContain(row);
    expect(frame()).toMatch(/Move 5 items to the (Trash|Recycle Bin)\?/);
    expect(fs.existsSync(at("b.ts"))).toBe(true);
    await confirm();
    expect(deletion().targets).toEqual([]);
    expect(fs.readdirSync(bin).sort()).toEqual(["alpha", "b.ts"]);
    expect(fs.existsSync(at("alpha"))).toBe(false);
    expect(tree().entries.map((entry) => entry.name)).not.toContain("alpha");
    expect(tree().openPaths.has(at("alpha"))).toBe(false);
    expect(useSelectionStore.getState().selected.size).toBe(0);
  });

  it("deletes nothing on Abort or Escape", async () => {
    await startDelete("b.ts");
    expect(frame()).toContain("Move 1 item to");
    await click("Abort");
    expect(deletion().targets).toEqual([]);
    await startDelete("b.ts");
    await send(ESCAPE);
    expect(deletion().targets).toEqual([]);
    expect(fs.readdirSync(bin)).toEqual([]);
  });

  it("has Delete preselected, because the trash keeps everything", async () => {
    await startDelete("b.ts");
    await send(ENTER);
    for (let i = 0; i < 40 && deletion().targets.length > 0; i++) await settle();
    expect(fs.readdirSync(bin)).toEqual(["b.ts"]);
  });

  it("is not offered for the open folder, also within a selection", async () => {
    await click(path.basename(project), MouseButtons.RIGHT);
    expect(menuIds()).not.toContain("delete");
    await send(ESCAPE);
    await run(() => useSelectionStore.setState({ selected: new Set([project, at("b.ts")]) }));
    await click("b.ts", MouseButtons.RIGHT);
    expect(menuIds()).not.toContain("delete");
  });

  it("does not list what a link points to, but lists hidden files", async () => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), "oberon-outside-"));
    fs.writeFileSync(path.join(outside, "secret.txt"), "");
    fs.symlinkSync(outside, at("alpha/link"));
    fs.mkdirSync(at("alpha/.git"));
    await startDelete("alpha");
    expect(deletion().rows).toEqual(["alpha/", "alpha/.git/", "alpha/inner/", "alpha/inner/deep.ts", "alpha/link", "alpha/one.ts"]);
    await confirm();
    expect(fs.readdirSync(outside)).toEqual(["secret.txt"]);
    fs.rmSync(outside, { recursive: true });
  });

  it("scrolls a long list in both directions", async () => {
    const long = `${"long-".repeat(20)}end.txt`;
    fs.mkdirSync(at("many"));
    for (let i = 0; i < 3000; i++) fs.writeFileSync(at(`many/${String(i).padStart(4, "0")}.txt`), "");
    fs.writeFileSync(at(`many/${long}`), "");
    await run(() => tree().openAndRead(project));
    await startDelete("many");
    expect(frame()).toContain("Move 3,002 items");
    expect(frame()).toContain("0003.txt");
    expect(frame()).not.toContain("0050.txt");
    const { x, y } = find("0003.txt");
    for (let i = 0; i < 8; i++) await setup.mockMouse.scroll(x, y, "down");
    await settle(150);
    expect(frame()).not.toContain("0003.txt");
    expect(frame()).toMatch(/many\/00\d\d\.txt/);
    for (let i = 0; i < 60; i++) await setup.mockMouse.scroll(x, y, "right");
    await settle(150);
    expect(frame()).not.toContain("many/00");
    for (const text of ["Delete", "Abort"]) expect(frame()).toContain(text);
  });

  it("closes the tabs of deleted files, but not those with unsaved changes", async () => {
    const carets = { before: { row: 0, col: 0 }, after: { row: 0, col: 1 }, index: 1 };
    await run(() => {
      editor().open(at("README.md"));
      editor().open(at("alpha/inner/deep.ts"));
      editor().open(at("alpha/one.ts"));
      editor().setContent(at("alpha/one.ts"), "Xconst one = 1;\n", carets);
      editor().activate(at("alpha/inner/deep.ts"));
    });
    await startDelete(" alpha");
    expect(frame()).toContain("unsaved changes: one.ts");
    await confirm();
    expect(editor().tabs.map((tab) => tab.path)).toEqual([at("README.md"), at("alpha/one.ts")]);
    expect(editor().tabs[1].content).toStartWith("Xconst");
    expect(editor().activePath).toBe(at("alpha/one.ts"));
  });

  it("says what is left if the trash fails, and lets you try again", async () => {
    setTrash((paths) => {
      fs.renameSync(paths[0], path.join(bin, "moved"));
      return Promise.resolve("The disk said no.");
    });
    await run(() => editor().open(at("b.ts")));
    await select("alpha", "b.ts");
    await startDelete(" alpha");
    await confirm();
    for (let i = 0; i < 40 && !deletion().isListed; i++) await settle();
    await settle();
    expect(frame()).toContain("1 of 2 selected items");
    expect(frame().replace(/[│\s]+/g, " ")).toContain("The disk said no.");
    expect(deletion().rows).toEqual(["b.ts"]);
    expect(editor().tabs).toHaveLength(1);
    // Success without a result, as macOS reports for an item that it cannot move.
    setTrash(() => Promise.resolve(null));
    await confirm();
    await settle();
    expect(frame()).toContain("Nothing was deleted.");
    expect(fs.existsSync(at("b.ts"))).toBe(true);
  });

  it("fits into a low window", async () => {
    setup.resize(60, 16);
    await settle();
    await startDelete("alpha");
    for (const text of ["Move 4 items", "alpha/", "Delete", "Abort"]) expect(frame()).toContain(text);
  });
});
