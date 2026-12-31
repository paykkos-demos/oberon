import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { rgbToHex } from "@opentui/core";
import { createRoot } from "@opentui/react";
import { createTestRenderer, type TestRendererSetup } from "@opentui/core/testing";
import { useAgentStore } from "../src/agent/agent-store";
import { NO_CONVERSATION, useConversationStore, type Conversation } from "../src/agent/conversation-store";
import type { OutputItem } from "../src/agent/output-items";
import { startQuestion } from "../src/agent/question";
import { CodeTreeView } from "../src/app/CodeTreeView";
import { useFocusStore } from "../src/app/focus-store";
import { useNavigationWidthStore } from "../src/app/navigation-width-store";
import { useEditorStore } from "../src/editor/editor-store";
import { useSelectionStore } from "../src/file-tree/selection-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { useNavigationStore } from "../src/navigation/navigation-store";
import { NAVIGATION_TABS } from "../src/navigation/navigation-tabs";
import { TOOLTIP_DELAY_MS } from "../src/shared/use-tooltip";
import { useOverlayStore } from "../src/shared/overlay-store";
import { DEFAULT_NAVIGATION_WIDTH } from "../src/shared/layout";
import { palette } from "../src/shared/theme";
import { createTempProject } from "./utils/temp-project";

describe("NavigationPanel", () => {
  const project = createTempProject();
  const inProject = (name: string) => path.join(project, name);
  // Opening the agent tab must not start the real opencode.
  const { connect } = useAgentStore.getState();
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  fs.mkdirSync(inProject("many"));
  for (let i = 10; i < 70; i++) fs.writeFileSync(inProject(`many/f${i}.ts`), "");

  const settle = async () => {
    await Bun.sleep(110);
    await setup.flush();
  };
  const frame = () => setup.captureCharFrame();
  const lines = () => frame().split("\n");
  /** The middle row of a tab. */
  const tabRow = (index: number) => 2 + 3 * index;
  const point = async (x: number, y: number) => {
    await setup.mockMouse.moveTo(x, y);
    await settle();
  };
  const clickTab = async (index: number) => {
    await setup.mockMouse.click(4, tabRow(index));
    await settle();
    await point(DEFAULT_NAVIGATION_WIDTH + 20, 20);
  };
  const cellAt = (x: number, y: number) => {
    let column = 0;
    for (const span of setup.captureSpans().lines[y].spans) {
      if (x < column + span.width) {
        const [fg, bg] = [span.fg, span.bg].map((color) => rgbToHex(color).toLowerCase());
        return { char: span.text[x - column], fg, bg };
      }
      column += span.width;
    }
    throw new Error(`no cell at ${x}, ${y}`);
  };
  /** The color of the leftmost column of a tab, beside its icon. */
  const tabColor = (index: number) => cellAt(1, tabRow(index)).bg;
  const hasTooltip = (label: string) => frame().includes(`│ ${label} │`);

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    useAgentStore.setState({ connect: async () => {} });
    useEditorStore.getState().closeAll();
    useTreeStore.getState().openFolder(project);
    useSelectionStore.setState({ selected: new Set(), cursor: null, anchor: null, revealed: null });
    useFocusStore.setState({ focused: "editor" });
    useNavigationStore.setState({ activeTab: "files" });
    useNavigationWidthStore.setState({ navigationWidth: DEFAULT_NAVIGATION_WIDTH });
    setup = await createTestRenderer({ width: 100, height: 26 });
    root = createRoot(setup.renderer);
    act(() => root.render(<CodeTreeView />));
    await settle();
  });
  afterEach(() => {
    act(() => root.unmount());
    setup.renderer.destroy();
    useNavigationStore.setState({ activeTab: "files" });
  });
  afterAll(() => {
    useTreeStore.getState().openFolder(process.cwd());
    useAgentStore.setState({ connect });
  });

  it("shows four tabs of three rows, with icons and no text or lines", () => {
    for (let i = 0; i < 4; i++) {
      const rows = [-1, 0, 1].map((offset) => lines()[tabRow(i) + offset].slice(1, 9));
      expect(rows.some((row) => row.trim() !== "")).toBe(true);
      expect(rows.join("")).not.toMatch(/[a-z─]/i);
    }
    expect(lines()[13].slice(1, 9).trim()).toBe("");
  });

  it("shows the file tree first, and names each tab in the title", async () => {
    expect(frame()).toContain("README.md");
    for (const [index, tab] of NAVIGATION_TABS.entries()) {
      if (index > 0) await clickTab(index);
      expect(lines()[0]).toContain(` ${tab.label.toLowerCase()} `);
      expect(frame().includes("▸")).toBe(index === 0);
    }
  });

  it("starts the content of both panels right below the frame", async () => {
    act(() => useEditorStore.getState().open(inProject("README.md")));
    await settle();
    const first = lines()[1];
    expect(first.slice(9, DEFAULT_NAVIGATION_WIDTH)).toContain("▾");
    expect(first.slice(DEFAULT_NAVIGATION_WIDTH)).toContain("README.md");
  });

  it("colors the tabs like the tabs of the editor, and the column down to the end", async () => {
    act(() => useFocusStore.setState({ focused: "navigation" }));
    await settle();
    expect([0, 1, 2, 3].map(tabColor)).toEqual([palette.surfaceFocus, palette.panel, palette.panel, palette.panel]);
    for (const y of [13, 23]) for (const x of [1, 8]) expect(cellAt(x, y).bg).toBe(palette.panel);
    expect(cellAt(9, 23).bg).toBe(palette.surfaceFocus);
    await point(4, tabRow(2));
    expect(tabColor(2)).toBe(palette.surfaceHover);
    await point(4, tabRow(0));
    expect(tabColor(0)).toBe(palette.surfaceFocus);
    expect(tabColor(2)).toBe(palette.panel);
    await clickTab(2);
    expect([0, 1, 2, 3].map(tabColor)).toEqual([palette.panel, palette.panel, palette.surfaceFocus, palette.panel]);
  });

  it("names the tab in a tooltip once the pointer has rested on it, also over the editor", async () => {
    setup.resize(50, 26);
    // The last column of the tab, which the tooltip covers.
    await point(8, tabRow(2));
    await Bun.sleep(TOOLTIP_DELAY_MS - 1500);
    await settle();
    expect(hasTooltip("Version control")).toBe(false);
    await Bun.sleep(1500);
    await settle();
    expect(hasTooltip("Version control")).toBe(true);
    expect(useOverlayStore.getState().overlays).toHaveLength(1);
    expect(lines()[tabRow(2) - 2].indexOf("╭")).toBe(8);
    await point(5, tabRow(2));
    expect(hasTooltip("Version control")).toBe(true);
    // Moving onto the tooltip closes it.
    await point(12, tabRow(2));
    expect(hasTooltip("Version control")).toBe(false);
    expect(useOverlayStore.getState().overlays).toHaveLength(0);
  }, 10_000);

  it("shows no tooltip after a click", async () => {
    await point(4, tabRow(3));
    await setup.mockMouse.click(4, tabRow(3));
    await Bun.sleep(TOOLTIP_DELAY_MS);
    await settle();
    expect(hasTooltip("Agent mode")).toBe(false);
  }, 10_000);

  it("counts the git changes in the corner of the version control tab", async () => {
    const corner = () => lines()[tabRow(2) - 1].slice(1, 9);
    await Bun.sleep(300);
    await settle();
    expect(corner()).toEndWith(" 66 ");
    expect(cellAt(8, tabRow(2) - 1).bg).toBe(palette.accent);
    expect(cellAt(8, tabRow(2)).bg).toBe(palette.panel);
    for (let i = 0; i < 40; i++) fs.writeFileSync(inProject(`new${i}.ts`), "");
    await Bun.sleep(1500);
    await settle();
    expect(corner()).toEndWith(" 99+ ");
    for (let i = 0; i < 40; i++) fs.rmSync(inProject(`new${i}.ts`));
  }, 10_000);

  it("takes the focus on a click, and keeps the tree's keys to the tree", async () => {
    await clickTab(1);
    expect(useFocusStore.getState().focused).toBe("navigation");
    setup.mockInput.pressArrow("down");
    await settle();
    expect(useSelectionStore.getState().cursor).toBeNull();
    await clickTab(0);
    setup.mockInput.pressArrow("down");
    await settle();
    expect(useSelectionStore.getState().cursor).not.toBeNull();
  });

  it("does not switch when a text selection ends on a tab", async () => {
    await setup.mockMouse.pressDown(70, 5);
    await setup.mockMouse.emitMouseEvent("drag", 4, tabRow(1));
    await setup.mockMouse.release(4, tabRow(1));
    await settle();
    expect(useNavigationStore.getState().activeTab).toBe("files");
  });

  it("keeps the tree's scroll position behind another tab", async () => {
    act(() => useTreeStore.getState().toggle(inProject("many")));
    await settle();
    for (let i = 0; i < 20; i++) await setup.mockMouse.scroll(15, 10, "down");
    await settle();
    const treeRows = () => lines().map((line) => line.slice(9, DEFAULT_NAVIGATION_WIDTH - 1)).join("\n");
    const before = treeRows();
    expect(before).not.toContain("alpha");
    await clickTab(3);
    expect(treeRows()).not.toBe(before);
    await clickTab(0);
    expect(treeRows()).toBe(before);
  });

  it("shows a file that was opened behind another tab", async () => {
    await clickTab(1);
    act(() => useEditorStore.getState().open(inProject("many/f50.ts")));
    await settle();
    await clickTab(0);
    const tree = lines().map((line) => line.slice(0, DEFAULT_NAVIGATION_WIDTH)).join("\n");
    for (const name of ["f47.ts", "f50.ts", "f53.ts"]) expect(tree).toContain(name);
  });

  describe("when the active tab is pressed again", () => {
    /** The column of the editor's left border. */
    const editorLeft = () => lines()[0].lastIndexOf("╭");

    it("shrinks to the tabs without a title, and returns to its width with any tab", async () => {
      act(() => useNavigationWidthStore.setState({ navigationWidth: 55 }));
      await settle();
      await clickTab(0);
      expect(lines()[0]).toStartWith(`╭${"─".repeat(8)}╮ ╭`);
      expect(lines()[0]).toEndWith("╮");
      expect(lines()[0]).toHaveLength(100);
      expect(frame()).not.toContain("README.md");
      expect([0, 1, 2, 3].map(tabColor).every((color) => color === palette.panel)).toBe(true);

      await clickTab(2);
      expect(editorLeft()).toBe(56);
      expect(lines()[0]).toContain(" version control ");
      await clickTab(2);
      expect(editorLeft()).toBe(11);
      expect(frame()).not.toContain("Changes");
      await clickTab(0);
      expect(editorLeft()).toBe(56);
      expect(frame()).toContain("README.md");
    });

    it("cannot be resized, and leaves the tree's keys alone", async () => {
      await clickTab(0);
      await point(10, 15);
      expect(frame()).not.toContain("↔");
      await setup.mockMouse.pressDown(10, 15);
      await setup.mockMouse.emitMouseEvent("drag", 40, 15);
      await setup.mockMouse.release(40, 15);
      setup.mockInput.pressArrow("down");
      await settle();
      expect(editorLeft()).toBe(11);
      expect(useSelectionStore.getState().cursor).toBeNull();
    });

    it("keeps the tree's scroll position, and shows a file opened meanwhile", async () => {
      const tree = () => lines().map((line) => line.slice(9, DEFAULT_NAVIGATION_WIDTH - 1)).join("\n");
      act(() => useTreeStore.getState().toggle(inProject("many")));
      await settle();
      for (let i = 0; i < 20; i++) await setup.mockMouse.scroll(15, 10, "down");
      await settle();
      const before = tree();
      await clickTab(0);
      await clickTab(0);
      expect(tree()).toBe(before);

      await clickTab(0);
      act(() => useEditorStore.getState().open(inProject("many/f60.ts")));
      await settle();
      await clickTab(0);
      for (const name of ["f57.ts", "f60.ts", "f63.ts"]) expect(tree()).toContain(name);
    });
  });

  it("keeps all tabs in reach in a low window", async () => {
    setup.resize(100, 14);
    await settle();
    await clickTab(3);
    expect(useNavigationStore.getState().activeTab).toBe("agent");
  });

  it("shows on the agent tab what the agent is doing, also from other tabs", async () => {
    /** The last cells of the tab's lowest row. */
    const corner = () => [5, 6, 7, 8].map((x) => cellAt(x, tabRow(3) + 1));
    const signs = () => corner().map(({ char }) => char).join("");
    const question: OutputItem = { kind: "question", id: "q", sessionID: "s", question: startQuestion([]), status: "open" };
    const failure: OutputItem = { kind: "note", id: "n", text: "No answer.", isError: true };
    const show = async (conversation: Partial<Conversation>) => {
      act(() => useConversationStore.setState({ ...NO_CONVERSATION, ...conversation }));
      await settle();
    };

    expect(signs()).not.toMatch(/[■?!✓]/);
    await show({ isRunning: true });
    expect(signs()).toBe("■■■■");
    const colors = () => corner().map(({ fg }) => fg).join();
    const before = colors();
    await settle();
    expect(colors()).not.toBe(before);

    await show({ isRunning: true, items: [question] });
    expect(signs().slice(1)).toBe(" ? ");
    expect(corner()[2].bg).toBe(palette.highlight);
    // A failure that the agent tries to get over is none yet.
    await show({ isRunning: true, items: [failure] });
    expect(signs()).toBe("■■■■");
    await show({ items: [failure] });
    expect(signs().slice(1)).toBe(" ! ");
    expect(corner()[2].bg).toBe(palette.gitDeleted);
    await show({ isFinished: true });
    expect(signs().slice(1)).toBe(" ✓ ");
    expect(corner()[2].bg).toBe(palette.gitAdded);
    await show({});
    expect(signs()).not.toMatch(/[■?!✓]/);

    act(() => useAgentStore.setState({ error: "opencode has stopped." }));
    await settle();
    expect(signs().slice(1)).toBe(" ! ");
    act(() => useAgentStore.setState({ error: null }));
  });
});
