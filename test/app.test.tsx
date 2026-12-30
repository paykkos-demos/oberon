import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import path from "node:path";
import { act } from "react";
import { createRoot } from "@opentui/react";
import { createTestRenderer, type TestRendererSetup } from "@opentui/core/testing";
import { App } from "../src/app/App";
import { useContextMenuStore } from "../src/menus/context-menu-store";
import { useEditorStore } from "../src/editor/editor-store";
import { useFocusStore } from "../src/app/focus-store";
import { useMenuBarStore } from "../src/menus/menu-bar-store";
import { useSelectionStore } from "../src/file-tree/selection-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { useViewStore } from "../src/app/view-store";
import { getRepaintToken } from "../src/shared/repaint-store";
import { fakeCommands } from "./utils/fake-commands";
import { createTempProject } from "./utils/temp-project";

describe("App", () => {
  const project = createTempProject();
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;
  let exits: number;

  const settle = async () => {
    await Bun.sleep(110);
    await setup.flush();
  };
  const frame = () => setup.captureCharFrame();
  const press = async (key: string, modifiers?: { ctrl?: boolean; shift?: boolean }) => {
    setup.mockInput.pressKey(key, modifiers);
    await settle();
  };
  const sendKeys = async (sequence: string) => {
    setup.renderer.stdin.emit("data", Buffer.from(sequence));
    await settle();
  };
  const click = async (x: number, y: number, button: 0 | 1 | 2 = 0, options = {}) => {
    await setup.mockMouse.click(x, y, button, options);
    await settle();
  };
  /** The screen position of a text, for clicking on it. */
  const find = (text: string) => {
    const lines = frame().split("\n");
    const y = lines.findIndex((line) => line.includes(text));
    expect(y).toBeGreaterThanOrEqual(0);
    return { x: lines[y].indexOf(text), y };
  };
  const inProject = (...names: string[]) => names.map((name) => path.join(project, name));
  const selected = () => [...useSelectionStore.getState().selected];
  const cursor = () => useSelectionStore.getState().cursor;

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    exits = 0;
    useEditorStore.getState().closeAll();
    useTreeStore.getState().openFolder(project);
    useSelectionStore.setState({ selected: new Set(), cursor: null, anchor: null });
    useFocusStore.setState({ focused: "navigation" });
    useMenuBarStore.getState().closeMenu();
    useContextMenuStore.getState().closeMenu();
    useViewStore.setState({ view: "code-tree" });
    setup = await createTestRenderer({ width: 100, height: 30 });
    root = createRoot(setup.renderer);
    act(() => root.render(<App onExit={() => exits++} />));
    await settle();
  });

  afterEach(() => {
    act(() => root.unmount());
    setup.renderer.destroy();
  });
  afterAll(() => useTreeStore.getState().openFolder(process.cwd()));

  it("goes from the welcome screen to the editor on Enter", async () => {
    act(() => useViewStore.setState({ view: "welcome" }));
    await settle();
    expect(frame()).toContain("Continue");
    expect(frame()).not.toContain("File");
    await press("RETURN");
    expect(frame()).toContain("file tree");
    expect(frame()).toContain("no file open");
  });

  it("names the quit key of the platform on the welcome screen", async () => {
    act(() => useViewStore.setState({ view: "welcome" }));
    setup.resize(100, 40);
    await settle();
    expect(frame()).toContain(`press ${process.platform === "darwin" ? "Cmd" : "Ctrl"}+W to quit`);
  });

  it("quits on Cmd+W on macOS and on Ctrl+W elsewhere", async () => {
    await press("w");
    await press("q", { ctrl: true });
    expect(exits).toBe(0);
    await sendKeys(process.platform === "darwin" ? "\x1b[119;9u" : "\x17");
    expect(exits).toBe(1);
  });

  it("drives the tree with the keyboard", async () => {
    await press("ARROW_DOWN");
    expect(cursor()).toBe(project);
    await press("ARROW_DOWN");
    expect(cursor()).toBe(inProject("alpha")[0]);
    await press("RETURN");
    expect(frame()).toContain("one.ts");
    await press("END");
    await press("RETURN");
    expect(useEditorStore.getState().activePath).toBe(inProject("README.md")[0]);
    expect(frame()).toContain("Some **bold** text.");
    await press("HOME");
    expect(cursor()).toBe(project);
    await press("ARROW_DOWN");
    await press(" ");
    await press("ARROW_DOWN", { shift: true });
    await press("ARROW_DOWN", { shift: true });
    expect(selected()).toEqual(inProject("alpha", "alpha/inner", "alpha/one.ts", "README.md"));
    await press("a", { ctrl: true });
    expect(selected().length).toBe(useTreeStore.getState().entries.length);
    await press("ESCAPE");
    expect(selected()).toEqual([]);
  });

  it("scrolls the editor left while a selection is dragged over the tree", async () => {
    const file = inProject("README.md")[0];
    act(() => {
      useEditorStore.setState({
        tabs: [{ path: file, name: "README.md", filetype: "text", content: `start${"-".repeat(120)}end` }],
        activePath: file,
        scrollOffsets: { [file]: { x: 20, y: 0 } },
      });
    });
    await settle();
    expect(frame()).not.toContain("start");
    const { y } = find("-----");
    await setup.mockMouse.pressDown(80, y);
    for (let i = 0; i < 9; i++) {
      await setup.mockMouse.emitMouseEvent("drag", 5, y);
      await settle();
    }
    expect(frame()).toContain("start");
    const textEdge = find("start").x;
    await setup.mockMouse.emitMouseEvent("drag", textEdge, y);
    await setup.mockMouse.release(textEdge, y);
    await settle();
    await setup.mockInput.typeText("Q");
    await settle();
    expect(useEditorStore.getState().tabs[0].content).toMatch(/^Q-+end$/);
  });

  it("selects and opens rows with the mouse", async () => {
    const alpha = find("alpha");
    const file = find("b.ts");
    await click(file.x, file.y);
    expect(selected()).toEqual(inProject("b.ts"));
    await click(alpha.x, alpha.y, 0, { modifiers: { ctrl: true } });
    expect(selected()).toEqual(inProject("b.ts", "alpha"));
    await click(alpha.x - 5, alpha.y);
    expect(frame()).toContain("one.ts");
    const one = find("one.ts");
    await setup.mockMouse.doubleClick(one.x, one.y);
    await settle();
    expect(useEditorStore.getState().activePath).toBe(inProject("alpha/one.ts")[0]);
    expect(useFocusStore.getState().focused).toBe("navigation");
  });

  it("moves focus to the panel that is clicked, and types there", async () => {
    act(() => useEditorStore.getState().open(inProject("b.ts")[0]));
    await settle();
    const text = find("const b");
    await click(text.x, text.y);
    expect(useFocusStore.getState().focused).toBe("editor");
    await press("a");
    expect(useEditorStore.getState().tabs[0].content).toBe("aconst b = 1;\n");
    expect(selected()).toEqual(inProject("b.ts"));
  });

  it("opens the context menu on a right-click and closes it", async () => {
    const file = find("b.ts");
    await click(file.x, file.y, 2);
    expect(frame()).toContain("Rename");
    expect(useContextMenuStore.getState().targetPaths).toEqual(inProject("b.ts"));
    await press("ARROW_DOWN");
    expect(useContextMenuStore.getState().highlightedIndex).toBe(1);
    expect(cursor()).toBe(inProject("b.ts")[0]);
    await press("ESCAPE");
    expect(frame()).not.toContain("Rename");
    await click(file.x, file.y, 2);
    await click(90, 25);
    expect(frame()).not.toContain("Rename");
    expect(useFocusStore.getState().focused).toBe("navigation");
  });

  it("opens the File menu, exits from it, and leaves focus alone", async () => {
    act(() => useFocusStore.setState({ focused: "editor" }));
    await click(3, 0);
    expect(frame()).toContain("Open Folder");
    await click(90, 25);
    expect(frame()).not.toContain("Open Folder");
    expect(useFocusStore.getState().focused).toBe("editor");
    await click(3, 0);
    await press("ARROW_DOWN");
    await press("RETURN");
    expect(exits).toBe(1);
    await click(3, 0);
    const exit = find("Exit");
    await click(exit.x, exit.y);
    expect(exits).toBe(2);
    expect(frame()).not.toContain("Open Folder");
  });

  it("switches and closes tabs", async () => {
    act(() => inProject("b.ts", "README.md").forEach(useEditorStore.getState().open));
    await settle();
    const lines = frame().split("\n");
    const y = lines.findIndex((line) => line.lastIndexOf("b.ts") > 35);
    const x = lines[y].lastIndexOf("b.ts");
    await click(x, y);
    expect(useEditorStore.getState().activePath).toBe(inProject("b.ts")[0]);
    expect(frame()).toContain("const b = 1;");
    const close = find("×");
    await click(close.x, close.y);
    expect(useEditorStore.getState().tabs.map((tab) => tab.name)).toEqual(["README.md"]);
  });

  it("continues from the welcome screen with a click", async () => {
    act(() => useViewStore.setState({ view: "welcome" }));
    await settle();
    const { x, y } = find("Continue");
    await click(x, y);
    expect(useViewStore.getState().view).toBe("code-tree");
  });

  it("opens and closes a folder with its arrow", async () => {
    const { x, y } = find("▸");
    await click(x, y);
    expect(frame()).toContain("one.ts");
    await click(x, y);
    expect(frame()).not.toContain("one.ts");
  });

  it("adds, removes and ranges rows like VS Code, and deselects on empty space", async () => {
    act(() => useTreeStore.getState().toggle(inProject("alpha")[0]));
    await settle();
    const shift = { modifiers: { shift: true } };
    const ctrl = { modifiers: { ctrl: true } };
    const [inner, one, b, readme] = ["inner", "one.ts", "b.ts", "README.md"].map(find);
    await click(b.x, b.y);
    await click(readme.x, readme.y, 0, shift);
    expect(selected()).toEqual(inProject("b.ts", "ignored.log", "README.md"));
    await click(one.x, one.y, 0, shift);
    expect(selected()).toEqual(inProject("alpha/one.ts", "Zeta", ".gitignore", "b.ts"));
    await click(one.x, one.y, 0, ctrl);
    expect(selected()).toEqual(inProject("Zeta", ".gitignore", "b.ts"));
    await click(inner.x, inner.y, 0, ctrl);
    const arrow = find("▸");
    await click(arrow.x, arrow.y, 0, ctrl);
    expect(selected()).toEqual(inProject("Zeta", ".gitignore", "b.ts"));
    expect(useTreeStore.getState().openPaths.has(inProject("alpha/inner")[0])).toBe(false);
    await click(20, 24);
    expect(selected()).toEqual([]);
    expect(cursor()).toBeNull();
  });

  it("keeps the selection when a folder is opened with its arrow, and drops rows that get hidden", async () => {
    const [file, arrow] = [find("b.ts"), find("▸")];
    await click(file.x, file.y);
    await click(arrow.x, arrow.y);
    expect(selected()).toEqual(inProject("b.ts"));
    const one = find("one.ts");
    await click(one.x, one.y, 0, { modifiers: { ctrl: true } });
    expect(selected()).toEqual(inProject("b.ts", "alpha/one.ts"));
    await click(arrow.x, arrow.y);
    expect(selected()).toEqual(inProject("b.ts"));
  });

  it.skipIf(process.platform !== "darwin")("takes Cmd from the keyboard for clicks, until the window loses focus", async () => {
    const [file, readme, alpha] = ["b.ts", "README.md", "alpha"].map(find);
    await click(file.x, file.y);
    await sendKeys("\x1b[57444;9u");
    await click(readme.x, readme.y);
    expect(selected()).toEqual(inProject("b.ts", "README.md"));
    await sendKeys("\x1b[57444;1:3u");
    await click(readme.x, readme.y);
    expect(selected()).toEqual(inProject("README.md"));
    await sendKeys("\x1b[57444;9u");
    act(() => void setup.renderer.emit("blur"));
    await click(alpha.x, alpha.y);
    expect(selected()).toEqual(inProject("alpha"));
  });

  it("only selects a file clicked in front of its name", async () => {
    const { y } = find("b.ts");
    await click(find("▸").x, y);
    expect(selected()).toEqual(inProject("b.ts"));
    expect([...useTreeStore.getState().openPaths]).toEqual([project]);
  });

  it("opens the context menu for the whole selection, or for the row outside it", async () => {
    const targets = () => useContextMenuStore.getState().targetPaths;
    const [file, readme, folder] = ["b.ts", "README.md", "alpha"].map(find);
    await click(file.x, file.y);
    await click(readme.x, readme.y, 0, { modifiers: { ctrl: true } });
    await click(file.x, file.y, 2);
    expect(targets()).toEqual(inProject("b.ts", "README.md"));
    await press("ESCAPE");
    await click(folder.x, folder.y, 2);
    expect(targets()).toEqual(inProject("alpha"));
    expect(selected()).toEqual(inProject("alpha"));
  });

  it("walks through a menu in both directions", async () => {
    const file = find("File");
    await click(file.x, file.y);
    await press("ARROW_UP");
    await press("RETURN");
    expect(exits).toBe(1);
    await click(file.x, file.y);
    await press("ARROW_DOWN");
    await press("ARROW_UP");
    expect(useMenuBarStore.getState().highlightedIndex).toBe(0);
  });

  it("opens the picked folder and closes the tabs, unless the dialog is cancelled", async () => {
    const openFolder = async (script: string) => {
      const commands = fakeCommands(["osascript", "zenity"], script);
      const file = find("File");
      await click(file.x, file.y);
      const entry = find("Open Folder");
      await click(entry.x, entry.y);
      await Bun.sleep(200);
      await settle();
      commands.restore();
    };
    act(() => useEditorStore.getState().open(inProject("b.ts")[0]));
    await openFolder("exit 1");
    expect(useTreeStore.getState().root).toBe(project);
    expect(useEditorStore.getState().tabs).toHaveLength(1);

    await openFolder(`echo "${inProject("alpha")[0]}"`);
    expect(useTreeStore.getState().root).toBe(inProject("alpha")[0]);
    expect(useEditorStore.getState().tabs).toEqual([]);
    expect(frame()).toContain("one.ts");
  });

  it("keeps tabs and text through a resize, and redraws the icons once", async () => {
    act(() => useEditorStore.getState().open(inProject("b.ts")[0]));
    act(() => useFocusStore.getState().setFocus("editor"));
    await settle();
    await setup.mockInput.typeText("X");
    await settle();
    const token = getRepaintToken();
    for (const width of [90, 80, 70]) setup.resize(width, 25);
    await Bun.sleep(150);
    await settle();
    expect(getRepaintToken()).toBe(token + 1);
    expect(frame()).toContain("Xconst b = 1;");
  });
});
