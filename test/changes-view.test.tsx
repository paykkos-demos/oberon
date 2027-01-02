import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { rgbToHex } from "@opentui/core";
import { createRoot } from "@opentui/react";
import { createTestRenderer, type TestRendererSetup } from "@opentui/core/testing";
import { CodeTreeView } from "../src/app/CodeTreeView";
import { useFocusStore } from "../src/app/focus-store";
import { useNavigationWidthStore } from "../src/app/navigation-width-store";
import { useEditorStore } from "../src/editor/editor-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { useNavigationStore } from "../src/navigation/navigation-store";
import { DEFAULT_NAVIGATION_WIDTH } from "../src/shared/layout";
import { palette } from "../src/shared/theme";
import { useChangeGroupsStore } from "../src/version-control/change-groups-store";
import { useChangeSelectionStore } from "../src/version-control/change-selection";
import { NO_SELECTION } from "../src/shared/list-selection";
import { createTempProject } from "./utils/temp-project";

/** The 24 rows of the window without the status bar, the frame and the button. */
const VISIBLE_ROWS = 18;

describe("ChangesView", () => {
  let project: string;
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  const git = (...args: string[]) =>
    spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: project });
  const write = (name: string, text = "changed") => fs.writeFileSync(path.join(project, name), text);
  const settle = async () => {
    await Bun.sleep(110);
    await setup.flush();
  };
  const width = () => useNavigationWidthStore.getState().navigationWidth;
  /** The list in the panel, without the frame, the tabs, the icons and the button. */
  const view = () =>
    setup.captureCharFrame().split("\n").slice(1, 1 + VISIBLE_ROWS)
      .map((line) => line.slice(9, width() - 1).replace(/[▀-▟]+|[↶+−]/g, "").replace(/\s+/g, " ").trim())
      .filter((line) => line !== "");
  const waitFor = async (isReady: () => boolean) => {
    for (let i = 0; i < 40 && !isReady(); i++) {
      await Bun.sleep(50);
      await setup.flush();
    }
  };
  const press = async (text: string) => {
    const y = setup.captureCharFrame().split("\n").findIndex((line) => line.slice(0, width()).includes(text));
    expect(y).toBeGreaterThan(0);
    await setup.mockMouse.click(14, y);
    await settle();
    return y;
  };
  const backgroundAt = (x: number, y: number) => {
    let column = 0;
    for (const span of setup.captureSpans().lines[y].spans) {
      column += span.width;
      if (x < column) return rgbToHex(span.bg).toLowerCase();
    }
    throw new Error(`no cell at ${x}, ${y}`);
  };

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    project = createTempProject();
    git("add", ".");
    git("commit", "-qm", "all");
    useEditorStore.getState().closeAll();
    useTreeStore.getState().openFolder(project);
    useFocusStore.setState({ focused: "editor" });
    useNavigationStore.setState({ activeTab: "version-control" });
    useChangeGroupsStore.setState({ collapsed: new Set() });
    useChangeSelectionStore.setState(NO_SELECTION);
    setup = await createTestRenderer({ width: 100, height: 24 });
    root = createRoot(setup.renderer);
    act(() => root.render(<CodeTreeView />));
    await waitFor(() => view()[0] === "no changes");
  });
  afterEach(() => {
    act(() => root.unmount());
    setup.renderer.destroy();
    useNavigationWidthStore.setState({ navigationWidth: DEFAULT_NAVIGATION_WIDTH });
    useNavigationStore.setState({ activeTab: "files" });
    useChangeGroupsStore.setState({ collapsed: new Set() });
  });
  afterAll(() => useTreeStore.getState().openFolder(process.cwd()));

  it("shows each group only while it has files, and follows the changes", async () => {
    expect(view()).toEqual(["no changes"]);
    write("b.ts");
    write("alpha/new.ts");
    await waitFor(() => view().length === 3);
    expect(view()).toEqual(["▾ Changes 2", "new.ts alpha U", "b.ts M"]);
    git("add", "b.ts");
    await waitFor(() => view().length === 4);
    expect(view()).toEqual(["▾ Staged 1", "b.ts M", "▾ Changes 1", "new.ts alpha U"]);
    git("add", ".");
    await waitFor(() => view().length === 3);
    expect(view()).toEqual(["▾ Staged 2", "new.ts alpha A", "b.ts M"]);
    git("commit", "-qm", "done");
    await waitFor(() => view().length === 1);
    expect(view()).toEqual(["no changes"]);
  });

  it("closes and opens a group with a click, and keeps it closed while files change", async () => {
    write("b.ts");
    git("add", "b.ts");
    write("README.md");
    await waitFor(() => view().length === 4);
    await press("Staged");
    expect(view()).toEqual(["▸ Staged 1", "▾ Changes 1", "README.md M"]);
    expect(useFocusStore.getState().focused).toBe("navigation");
    git("add", ".");
    await waitFor(() => view().length === 1);
    expect(view()).toEqual(["▸ Staged 2"]);
    await press("Staged");
    expect(view()).toEqual(["▾ Staged 2", "README.md M", "b.ts M"]);
  });

  const selected = () => [...useChangeSelectionStore.getState().selected];
  const rowOf = (text: string) =>
    setup.captureCharFrame().split("\n").findIndex((line) => line.slice(0, width()).includes(text));
  const clickRow = async (text: string, modifiers = {}) => {
    await setup.mockMouse.click(14, rowOf(text), 0, { modifiers });
    await settle();
  };

  it("selects files like the file tree, across both groups", async () => {
    write("b.ts");
    git("add", "b.ts");
    write("README.md");
    write("n1.ts");
    write("n2.ts");
    await waitFor(() => view().length === 6);
    await clickRow("b.ts");
    expect(selected()).toEqual(["staged:b.ts"]);
    expect(backgroundAt(30, rowOf("b.ts"))).toBe(palette.surfaceSelected);
    await clickRow("n1.ts", { shift: true });
    expect(selected()).toEqual(["staged:b.ts", "unstaged:README.md", "unstaged:n1.ts"]);
    await clickRow("README.md", { ctrl: true });
    expect(selected()).toEqual(["staged:b.ts", "unstaged:n1.ts"]);
    act(() => setup.mockInput.pressArrow("down", { shift: true }));
    await settle();
    expect(selected()).toEqual(["unstaged:README.md", "unstaged:n1.ts"]);
    git("add", "n1.ts");
    await waitFor(() => selected().length === 1);
    expect(selected()).toEqual(["unstaged:README.md"]);
    await setup.mockMouse.click(14, 18);
    await settle();
    expect(selected()).toEqual([]);
  });

  it("scrolls to the cursor when it moves out of view", async () => {
    for (let i = 100; i < 200; i++) write(`f${i}.txt`);
    await waitFor(() => view().length === VISIBLE_ROWS);
    await clickRow("f100.txt");
    act(() => setup.mockInput.pressKey("END"));
    await settle();
    await settle();
    expect(view().at(-1)).toContain("f199.txt");
    act(() => setup.mockInput.pressArrow("up"));
    await settle();
    expect(view().at(-1)).toContain("f199.txt");
    expect(useChangeSelectionStore.getState().cursor).toBe("unstaged:f198.txt");
  });

  it("opens nothing on a click with Shift, Cmd or Ctrl, and colors the row under the pointer", async () => {
    write("b.ts");
    await waitFor(() => view().length === 2);
    const y = rowOf("b.ts");
    await clickRow("b.ts", { ctrl: true });
    await clickRow("b.ts", { shift: true });
    expect(view()).toEqual(["▾ Changes 1", "b.ts M"]);
    expect(useEditorStore.getState().tabs).toEqual([]);
    await setup.mockMouse.moveTo(30, y - 1);
    await settle();
    expect(backgroundAt(30, y - 1)).toBe(palette.surfaceHover);
    const group = setup.captureSpans().lines[y - 1].spans.filter(({ text }) => /▾|Changes/.test(text));
    expect(group.length).toBeGreaterThan(0);
    for (const { fg } of group) expect(rgbToHex(fg)).toBe(palette.highlight);
    await setup.mockMouse.moveTo(30, y);
    await settle();
    expect(backgroundAt(30, y - 1)).toBe(palette.surfaceFocus);
    expect(backgroundAt(30, y)).toBe(palette.surfaceSelected);
    write("c.ts");
    await waitFor(() => view().length === 3);
    await setup.mockMouse.moveTo(30, rowOf("c.ts"));
    await settle();
    expect(backgroundAt(30, rowOf("c.ts"))).toBe(palette.surfaceHover);
  });

  it("shortens long names instead of scrolling sideways", async () => {
    useNavigationWidthStore.setState({ navigationWidth: 36 });
    write("alpha/inner/a-name-that-is-much-too-long.test.ts");
    await waitFor(() => view().length === 2);
    expect(view()[1]).toMatch(/^a\S*\.{3}\S*s U$/);
    expect(setup.captureCharFrame()).not.toContain("◀");
    useNavigationWidthStore.setState({ navigationWidth: 76 });
    await settle();
    expect(view()[1]).toBe("a-name-that-is-much-too-long.test.ts alpha/inner U");
  });

  it("scrolls through a long list to its end", async () => {
    for (let i = 100; i < 300; i++) write(`f${i}.txt`);
    await waitFor(() => view().length === VISIBLE_ROWS);
    for (let i = 0; i < 220; i++) await setup.mockMouse.scroll(20, 10, "down");
    await settle();
    await settle();
    expect(view().at(-1)).toContain("f299.txt U");
    expect(view()).toHaveLength(VISIBLE_ROWS);
    for (let i = 0; i < 220; i++) await setup.mockMouse.scroll(20, 10, "up");
    await settle();
    await settle();
    expect(view()[0]).toContain("Changes 200");
  });
});
