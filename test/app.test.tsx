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
  const click = async (x: number, y: number, button: 0 | 1 | 2 = 0, options = {}) => {
    await setup.mockMouse.click(x, y, button, options);
    await settle();
  };
  /** The screen position of a text, for clicking on it. */
  const find = (text: string) => {
    const lines = frame().split("\n");
    const y = lines.findIndex((line) => line.includes(text));
    expect(y).toBeGreaterThanOrEqual(0);
    return { x: lines[y]!.indexOf(text), y };
  };
  const inProject = (...names: string[]) => names.map((name) => path.join(project, name));
  const selected = () => [...useSelectionStore.getState().selectedPaths];
  const cursor = () => useSelectionStore.getState().cursorPath;

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    exits = 0;
    useEditorStore.getState().closeAll();
    useTreeStore.getState().openFolder(project);
    useSelectionStore.setState({ selectedPaths: new Set(), cursorPath: null, anchorPath: null });
    useFocusStore.setState({ focused: "tree" });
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

  it("quits on Ctrl+Q only", async () => {
    await press("q");
    expect(exits).toBe(0);
    await press("q", { ctrl: true });
    expect(exits).toBe(1);
  });

  it("drives the tree with the keyboard", async () => {
    await press("ARROW_DOWN");
    expect(cursor()).toBe(inProject("alpha")[0]!);
    await press("RETURN");
    expect(frame()).toContain("one.ts");
    await press("END");
    await press("RETURN");
    expect(useEditorStore.getState().activePath).toBe(inProject("README.md")[0]!);
    expect(frame()).toContain("Some **bold** text.");
    await press("HOME");
    await press(" ");
    await press("ARROW_DOWN");
    await press("ARROW_DOWN");
    await press("v");
    expect(selected()).toEqual(inProject("alpha", "alpha/inner", "alpha/one.ts"));
    await press("a");
    expect(selected().length).toBe(useTreeStore.getState().entries.length);
    await press("ESCAPE");
    expect(selected()).toEqual([]);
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
    expect(useEditorStore.getState().activePath).toBe(inProject("alpha/one.ts")[0]!);
    expect(useFocusStore.getState().focused).toBe("tree");
  });

  it("moves focus to the panel that is clicked, and types there", async () => {
    act(() => useEditorStore.getState().open(inProject("b.ts")[0]!));
    await settle();
    const text = find("const b");
    await click(text.x, text.y);
    expect(useFocusStore.getState().focused).toBe("editor");
    await press("a");
    expect(useEditorStore.getState().tabs[0]!.content).toBe("aconst b = 1;\n");
    expect(selected()).toEqual([]);
  });

  it("opens the context menu on a right-click and closes it", async () => {
    const file = find("b.ts");
    await click(file.x, file.y, 2);
    expect(frame()).toContain("Rename");
    expect(useContextMenuStore.getState().targetPaths).toEqual(inProject("b.ts"));
    await press("ARROW_DOWN");
    expect(useContextMenuStore.getState().highlightedIndex).toBe(1);
    expect(cursor()).toBe(inProject("b.ts")[0]!);
    await press("ESCAPE");
    expect(frame()).not.toContain("Rename");
    await click(file.x, file.y, 2);
    await click(90, 25);
    expect(frame()).not.toContain("Rename");
    expect(useFocusStore.getState().focused).toBe("tree");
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
    const x = lines[y]!.lastIndexOf("b.ts");
    await click(x, y);
    expect(useEditorStore.getState().activePath).toBe(inProject("b.ts")[0]!);
    expect(frame()).toContain("const b = 1;");
    const close = find("×");
    await click(close.x, close.y);
    expect(useEditorStore.getState().tabs.map((tab) => tab.name)).toEqual(["README.md"]);
  });
});
