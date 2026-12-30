import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { createRoot } from "@opentui/react";
import { createTestRenderer, type TestRendererSetup } from "@opentui/core/testing";
import { CodeTreeView } from "../src/app/CodeTreeView";
import { useFocusStore } from "../src/app/focus-store";
import { useEditorStore } from "../src/editor/editor-store";
import { selectOnly } from "../src/shared/list-selection";
import { useSelectionStore } from "../src/file-tree/selection-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { createTempProject } from "./utils/temp-project";

describe("The tree follows the active tab", () => {
  const project = createTempProject();
  const inProject = (name: string) => path.join(project, name);
  const top = inProject("README.md");
  const middle = inProject("many/f30.ts");
  const deep = inProject("many/one/two/three/four/five/a-name-wider-than-the-tree.ts");
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  fs.mkdirSync(path.dirname(deep), { recursive: true });
  fs.writeFileSync(deep, "");
  for (let i = 10; i < 70; i++) fs.writeFileSync(inProject(`many/f${i}.ts`), "");

  const settle = async () => {
    await Bun.sleep(110);
    await setup.flush();
  };
  const editor = () => useEditorStore.getState();
  const selected = () => [...useSelectionStore.getState().selected];
  const lines = () => setup.captureCharFrame().split("\n");
  /** The tree's own part of the screen, without the tab bar. */
  const tree = () => lines().map((line) => line.slice(0, 48));
  const rowOf = (text: string) => tree().findIndex((line) => line.includes(text));
  const clickTab = async (name: string) => {
    const y = lines().findIndex((line) => line.indexOf(name, 48) !== -1);
    expect(y).toBeGreaterThanOrEqual(0);
    await setup.mockMouse.click(lines()[y].indexOf(name, 48) + 1, y);
    await settle();
  };
  const show = async (file: string) => {
    act(() => editor().open(file));
    await settle();
  };

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    editor().closeAll();
    useTreeStore.getState().openFolder(project);
    useSelectionStore.setState({ selected: new Set(), cursor: null, anchor: null, revealed: null });
    useFocusStore.setState({ focused: "editor" });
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

  it("opens the folders, selects the file and keeps rows around it", async () => {
    await show(top);
    await show(middle);
    expect(selected()).toEqual([middle]);
    for (const name of ["f27.ts", "f30.ts", "f33.ts"]) expect(rowOf(name)).toBeGreaterThan(0);
    expect(rowOf("f34.ts")).toBe(-1);

    await clickTab("README.md");
    expect(selected()).toEqual([top]);
    expect(rowOf("README.md")).toBeGreaterThan(0);

    await clickTab("f30.ts");
    expect(selected()).toEqual([middle]);
    for (const name of ["f27.ts", "f30.ts", "f33.ts"]) expect(rowOf(name)).toBeGreaterThan(0);
    expect(rowOf("f26.ts")).toBe(-1);
    expect(useFocusStore.getState().focused).toBe("editor");
  });

  it("scrolls back even if the cursor is already on the file", async () => {
    await show(middle);
    await show(top);
    act(() => useSelectionStore.setState(selectOnly(middle)));
    await settle();
    for (let i = 0; i < 40; i++) await setup.mockMouse.scroll(15, 10, "up");
    await settle();
    expect(rowOf("f30.ts")).toBe(-1);
    await clickTab("f30.ts");
    expect(rowOf("f30.ts")).toBeGreaterThan(0);
  });

  it("opens a closed folder again, but only when the tab changes", async () => {
    await show(middle);
    act(() => useTreeStore.getState().toggle(inProject("many")));
    await settle();
    expect(rowOf("f30.ts")).toBe(-1);
    await show(top);
    await clickTab("f30.ts");
    expect(rowOf("f30.ts")).toBeGreaterThan(0);
  });

  it("scrolls sideways to a deep file and back", async () => {
    await show(deep);
    expect(rowOf("▸")).toBe(-1);
    expect(rowOf("a-name-wider")).toBeGreaterThan(0);
    await show(top);
    expect(rowOf("README.md")).toBeGreaterThan(0);
  });

  it("follows the next tab when one is closed", async () => {
    await show(top);
    await show(middle);
    act(() => editor().close(middle));
    await settle();
    expect(selected()).toEqual([top]);
  });

  it("selects nothing for a file outside the folder", async () => {
    await show(top);
    await show(path.join(import.meta.dir, "app.test.tsx"));
    expect(selected()).toEqual([]);
  });
});
