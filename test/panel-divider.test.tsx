import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import path from "node:path";
import { act } from "react";
import { parseColor } from "@opentui/core";
import { createRoot } from "@opentui/react";
import { createTestRenderer, type TestRendererSetup } from "@opentui/core/testing";
import { CodeTreeView } from "../src/app/CodeTreeView";
import { useFocusStore } from "../src/app/focus-store";
import { useNavigationWidthStore } from "../src/app/navigation-width-store";
import { useEditorStore } from "../src/editor/editor-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { DEFAULT_NAVIGATION_WIDTH, fitNavigationWidth, MIN_EDITOR_WIDTH, MIN_NAVIGATION_WIDTH } from "../src/shared/layout";
import { palette } from "../src/shared/theme";
import { createTempProject } from "./utils/temp-project";

const WIDTH = 100;

describe("PanelDivider", () => {
  const project = createTempProject();
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  const settle = async () => {
    await Bun.sleep(110);
    await setup.flush();
  };
  const mouse = async (type: "move" | "down" | "drag" | "up", x: number, y = 10) => {
    if (type === "down") await setup.mockMouse.pressDown(x, y);
    else if (type === "up") await setup.mockMouse.release(x, y);
    else if (type === "move") await setup.mockMouse.moveTo(x, y);
    else await setup.mockMouse.emitMouseEvent("drag", x, y);
    await settle();
  };
  const lines = () => setup.captureCharFrame().split("\n");
  /** The column of the editor's left border, from its rounded corner in the first row. */
  const editorLeft = () => lines()[0].lastIndexOf("╭");
  const background = (x: number, y: number) => {
    let column = 0;
    for (const span of setup.captureSpans().lines[y].spans) {
      column += span.width;
      if (x < column) return span.bg.toInts();
    }
    throw new Error(`no cell at ${x}, ${y}`);
  };
  const color = (hex: string) => parseColor(hex).toInts();

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    useEditorStore.getState().closeAll();
    useTreeStore.getState().openFolder(project);
    useFocusStore.setState({ focused: "navigation" });
    useNavigationWidthStore.setState({ navigationWidth: DEFAULT_NAVIGATION_WIDTH });
    setup = await createTestRenderer({ width: WIDTH, height: 24 });
    root = createRoot(setup.renderer);
    act(() => root.render(<CodeTreeView />));
    await settle();
  });

  afterEach(() => {
    act(() => root.unmount());
    setup.renderer.destroy();
    useNavigationWidthStore.setState({ navigationWidth: DEFAULT_NAVIGATION_WIDTH });
  });
  afterAll(() => useTreeStore.getState().openFolder(process.cwd()));

  it("leaves no gap between the panels, and lights up both borders under the pointer", async () => {
    const x = DEFAULT_NAVIGATION_WIDTH;
    const atRest = [color(palette.surfaceFocus), color(palette.panel)];
    const borders = () => [background(x - 1, 5), background(x, 5)];
    expect(lines()[5].slice(x - 1, x + 1)).toBe("││");
    expect(borders()).toEqual(atRest);
    for (const border of [x - 1, x]) {
      await mouse("move", border, 5);
      expect(borders()[0]).not.toEqual(atRest[0]);
      expect(borders()[1]).not.toEqual(atRest[1]);
      expect(lines()[5].slice(x - 1, x + 1)).toBe("││");
      await mouse("move", x + 10, 5);
      expect(borders()).toEqual(atRest);
    }
  });

  it("follows the pointer in both directions and keeps the focus", async () => {
    await mouse("move", 48);
    await mouse("down", 48);
    await mouse("drag", 50);
    expect(editorLeft()).toBe(50);
    expect(background(50, 5)).not.toEqual(color(palette.panel));
    await mouse("drag", 30);
    expect(editorLeft()).toBe(30);
    await mouse("up", 30);
    await mouse("move", 60);
    expect(editorLeft()).toBe(30);
    expect(background(30, 5)).toEqual(color(palette.panel));
    expect(useFocusStore.getState().focused).toBe("navigation");
  });

  it("can be dragged by both borders, without a jump at the start", async () => {
    await mouse("down", 47);
    await mouse("drag", 47);
    expect(editorLeft()).toBe(48);
    await mouse("drag", 55);
    await mouse("up", 55);
    expect(editorLeft()).toBe(56);
    await mouse("down", 56);
    await mouse("drag", 50);
    await mouse("up", 50);
    expect(editorLeft()).toBe(50);
    expect(useFocusStore.getState().focused).toBe("navigation");
  });

  it("stops while both panels are still usable", async () => {
    await mouse("down", 48);
    await mouse("drag", 0);
    expect(editorLeft()).toBe(MIN_NAVIGATION_WIDTH);
    await mouse("drag", WIDTH - 1);
    expect(editorLeft()).toBe(WIDTH - MIN_EDITOR_WIDTH);
    // Far away from the borders, over the editor.
    await mouse("up", WIDTH - 1);
    expect(useFocusStore.getState().focused).toBe("navigation");
  });

  it("makes room in a small terminal and returns to the chosen width", async () => {
    act(() => useNavigationWidthStore.getState().setNavigationWidth(60));
    setup.resize(70, 24);
    await settle();
    expect(editorLeft()).toBe(70 - MIN_EDITOR_WIDTH);
    setup.resize(WIDTH, 24);
    await settle();
    expect(editorLeft()).toBe(60);
    expect(fitNavigationWidth(60, 10)).toBe(MIN_NAVIGATION_WIDTH);
  });

  it("wraps the tabs to the editor's new width", async () => {
    act(() => ["b.ts", "README.md"].forEach((name) => useEditorStore.getState().open(path.join(project, name))));
    await settle();
    const tabRow = (name: string) => lines().findIndex((line) => line.slice(editorLeft()).includes(` ${name} `));
    expect(tabRow("README.md")).toBe(tabRow("b.ts"));
    await mouse("down", 48);
    await mouse("drag", 70);
    await mouse("up", 70);
    expect(tabRow("README.md")).toBeGreaterThan(tabRow("b.ts"));
  });

  it("leaves a text selection alone, and is not dragged by one", async () => {
    act(() => useEditorStore.getState().open(path.join(project, "b.ts")));
    await settle();
    const y = lines().findIndex((line) => line.includes("const b"));
    const x = lines()[y].indexOf("const b");
    await mouse("down", x + 5, y);
    await mouse("drag", x, y);
    await mouse("drag", 48, y);
    expect(editorLeft()).toBe(48);
    await mouse("drag", x, y);
    await mouse("up", x, y);
    const selected = () => setup.renderer.getSelection()?.getSelectedText();
    expect(selected()).toBe("const ");
    await mouse("down", 48);
    await mouse("drag", 55);
    await mouse("up", 55);
    expect(editorLeft()).toBe(55);
    expect(selected()).toBe("const ");
  });
});
