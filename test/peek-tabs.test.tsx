import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { TextAttributes } from "@opentui/core";
import { createRoot } from "@opentui/react";
import { createTestRenderer, type TestRendererSetup } from "@opentui/core/testing";
import { CodeTreeView } from "../src/app/CodeTreeView";
import { useFocusStore } from "../src/app/focus-store";
import { useEditorStore } from "../src/editor/editor-store";
import { useSelectionStore } from "../src/file-tree/selection-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { createTempProject } from "./utils/temp-project";

const TREE_WIDTH = 48;

describe("Peek tabs", () => {
  const project = createTempProject();
  const inProject = (name: string) => path.join(project, name);
  const [b, readme, one, deep, windows] = ["b.ts", "README.md", "alpha/one.ts", "alpha/inner/deep.ts", "crlf.txt"].map(inProject);
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  fs.writeFileSync(windows, "one\r\ntwo\r\n");

  const settle = async () => {
    await Bun.sleep(110);
    await setup.flush();
  };
  const editor = () => useEditorStore.getState();
  const tabs = () => editor().tabs.map((tab) => tab.name);
  /** The open folders below the root. */
  const openFolders = () =>
    [...useTreeStore.getState().openPaths].map((dir) => path.relative(project, dir)).filter(Boolean).sort();
  const lines = () => setup.captureCharFrame().split("\n");
  const inTree = (name: string) => {
    const y = lines().findIndex((line) => line.slice(0, TREE_WIDTH).includes(name));
    expect(y).toBeGreaterThanOrEqual(0);
    return { x: lines()[y].indexOf(name), y };
  };
  const inTabs = (name: string) => {
    const y = lines().findIndex((line) => line.includes(name, TREE_WIDTH));
    expect(y).toBeGreaterThanOrEqual(0);
    return { x: lines()[y].indexOf(name, TREE_WIDTH) + 1, y };
  };
  const click = async ({ x, y }: { x: number; y: number }, modifiers = {}) => {
    await setup.mockMouse.click(x, y, 0, { modifiers });
    await settle();
  };
  /** A click that cannot be the second half of a double-click. */
  const clickOnce = async (at: { x: number; y: number }, modifiers = {}) => {
    await Bun.sleep(400);
    await click(at, modifiers);
  };
  const run = async (action: () => void) => {
    act(action);
    await settle();
  };
  const italic = () =>
    setup.captureSpans().lines.flatMap((line) => line.spans)
      .filter((span) => (span.attributes & TextAttributes.ITALIC) !== 0)
      .map((span) => span.text.trim());

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    editor().closeAll();
    useTreeStore.getState().openFolder(project);
    useSelectionStore.setState({ selectedPaths: new Set(), cursorPath: null, anchorPath: null, revealed: null });
    useFocusStore.setState({ focused: "navigation" });
    setup = await createTestRenderer({ width: 110, height: 24 });
    root = createRoot(setup.renderer);
    act(() => root.render(<CodeTreeView />));
    await settle();
  });
  afterEach(() => {
    act(() => root.unmount());
    setup.renderer.destroy();
  });
  afterAll(() => {
    editor().closeAll();
    useTreeStore.getState().openFolder(process.cwd());
  });

  it("opens on a single click, in italics, and makes way for the next one", async () => {
    await click(inTree("b.ts"));
    expect(editor().peekPath).toBe(b);
    expect(italic()).toEqual(["b.ts"]);
    expect(useFocusStore.getState().focused).toBe("navigation");
    await clickOnce(inTree("README.md"));
    expect(tabs()).toEqual(["README.md"]);
    expect(italic()).toEqual(["README.md"]);
  });

  it("opens a regular tab on a double-click in the tree", async () => {
    await click(inTree("b.ts"));
    await click(inTree("b.ts"));
    expect(editor().peekPath).toBeNull();
    expect(italic()).toEqual([]);
    await clickOnce(inTree("README.md"));
    expect(tabs()).toEqual(["b.ts", "README.md"]);
    expect(editor().peekPath).toBe(readme);
  });

  it("closes when another tab is selected, but not when it is clicked itself", async () => {
    await run(() => editor().open(b));
    await run(() => editor().peek(readme));
    await click(inTabs("README.md"));
    expect(tabs()).toEqual(["b.ts", "README.md"]);
    await click(inTabs("b.ts"));
    expect(tabs()).toEqual(["b.ts"]);
    expect(editor()).toMatchObject({ activePath: b, peekPath: null });
  });

  it("stays after a double-click on its title", async () => {
    await run(() => editor().open(b));
    await run(() => editor().peek(deep));
    await click(inTabs("deep.ts"));
    expect(italic()).toEqual(["deep.ts"]);
    await click(inTabs("deep.ts"));
    expect(italic()).toEqual([]);
    await click(inTabs("b.ts"));
    expect(tabs()).toEqual(["b.ts", "deep.ts"]);
    expect(openFolders()).toEqual(["alpha", "alpha/inner"]);
  });

  it("stays once its text is edited, but not because it was loaded", async () => {
    await run(() => editor().peek(windows));
    expect(editor().peekPath).toBe(windows);
    await run(() => useFocusStore.getState().setFocus("editor"));
    await setup.mockInput.typeText("X");
    await settle();
    expect(editor().peekPath).toBeNull();
    await run(() => editor().open(b));
    expect(editor().tabs[0].content).toStartWith("Xone");
  });

  it("closes only the folders that were opened for it", async () => {
    await run(() => editor().open(b));
    await run(() => editor().peek(deep));
    expect(openFolders()).toEqual(["alpha", "alpha/inner"]);
    await click(inTabs("b.ts"));
    expect(openFolders()).toEqual([]);

    await run(() => useTreeStore.getState().toggle(inProject("alpha")));
    await run(() => editor().peek(deep));
    await run(() => editor().close(deep));
    expect(openFolders()).toEqual(["alpha"]);
  });

  it("closes its folders when it was the only tab", async () => {
    await run(() => editor().peek(deep));
    await run(() => editor().close(deep));
    expect(editor().tabs).toEqual([]);
    expect(openFolders()).toEqual([]);
  });

  it("hands folders on to the next peek tab that needs them", async () => {
    await run(() => editor().peek(deep));
    await run(() => editor().peek(one));
    expect(openFolders()).toEqual(["alpha"]);
    await run(() => editor().peek(b));
    expect(openFolders()).toEqual([]);
  });

  it("leaves a folder alone that the user closed and opened again", async () => {
    await run(() => editor().peek(one));
    await run(() => useTreeStore.getState().toggle(inProject("alpha")));
    await run(() => useTreeStore.getState().toggle(inProject("alpha")));
    await run(() => editor().peek(b));
    expect(openFolders()).toEqual(["alpha"]);
  });

  it("counts a double-click for the first row, even if the rows moved in between", async () => {
    await run(() => editor().peek(deep));
    const at = inTree("README.md");
    await click(at);
    expect(inTree("README.md").y).not.toBe(at.y);
    await click(at);
    expect(tabs()).toEqual(["README.md"]);
    expect(editor().peekPath).toBeNull();
  });

  it("opens nothing for a click on a folder, with Ctrl or Shift, or at the end of a drag", async () => {
    await clickOnce(inTree("alpha"));
    await clickOnce(inTree("b.ts"), { ctrl: true });
    await clickOnce(inTree("README.md"), { shift: true });
    expect(tabs()).toEqual([]);

    await run(() => editor().open(b));
    const text = inTabs("const");
    const row = inTree("README.md");
    await setup.mockMouse.pressDown(text.x + 5, text.y);
    for (const x of [text.x, row.x + 3, row.x]) await setup.mockMouse.emitMouseEvent("drag", x, row.y);
    await setup.mockMouse.release(row.x, row.y);
    await settle();
    expect(tabs()).toEqual(["b.ts"]);
    await clickOnce(row);
    expect(tabs()).toEqual(["b.ts", "README.md"]);
  });
});
