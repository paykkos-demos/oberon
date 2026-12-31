import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { rgbToHex } from "@opentui/core";
import { createRoot } from "@opentui/react";
import type { TestRendererSetup } from "@opentui/core/testing";
import { App } from "../src/app/App";
import { useFocusStore } from "../src/app/focus-store";
import { useNavigationWidthStore } from "../src/app/navigation-width-store";
import { useViewStore } from "../src/app/view-store";
import { useEditorStore } from "../src/editor/editor-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { useNavigationStore } from "../src/navigation/navigation-store";
import { NEW_SEARCH, useSearchStore } from "../src/search/search-store";
import { SEARCH_DELAY_MS } from "../src/search/use-search";
import { DEFAULT_NAVIGATION_WIDTH, MIN_NAVIGATION_WIDTH } from "../src/shared/layout";
import { palette } from "../src/shared/theme";
import { TOOLTIP_DELAY_MS } from "../src/shared/use-tooltip";
import { createAppRenderer } from "./utils/app-renderer";
import { createTempProject } from "./utils/temp-project";

describe("Search tab", () => {
  let project: string;
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  const settle = async (ms = 110) => {
    await Bun.sleep(ms);
    await setup.flush();
  };
  const width = () => useNavigationWidthStore.getState().navigationWidth;
  const lines = () => setup.captureCharFrame().split("\n");
  /** The tab's content, without the panel's frame, the navigation tabs and the icons. */
  const view = () =>
    lines().slice(2, 28)
      .map((line) => line.slice(9, width() - 1).replace(/[▀-▟]+|[▲▼]/g, "").replace(/\s+/g, " ").trim())
      .filter((line) => line !== "");
  const waitFor = async (isReady: () => boolean) => {
    for (let i = 0; i < 60 && !isReady(); i++) await settle(50);
    expect(isReady()).toBe(true);
  };
  const find = (text: string) => {
    const y = lines().findIndex((line) => line.slice(0, width()).includes(text));
    expect(y).toBeGreaterThan(0);
    return { x: lines()[y].indexOf(text), y };
  };
  const click = async (text: string, below = 0) => {
    const { x, y } = find(text);
    await setup.mockMouse.click(x + 1, y + below);
    await settle();
  };
  const type = async (text: string) => {
    await setup.mockInput.typeText(text);
    await settle();
  };
  const backgroundAt = ({ x, y }: { x: number; y: number }) => {
    let column = 0;
    for (const span of setup.captureSpans().lines[y].spans) {
      column += span.width;
      if (x < column) return rgbToHex(span.bg).toLowerCase();
    }
    throw new Error(`no cell at ${x}, ${y}`);
  };
  const options = () => useSearchStore.getState().options;
  const editor = () => useEditorStore.getState();

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    project = createTempProject();
    fs.writeFileSync(path.join(project, "alpha/one.ts"), "const one = 1;\nconst two = one;\n\nexport { One };\n");
    editor().closeAll();
    useTreeStore.getState().openFolder(project);
    useViewStore.setState({ view: "code-tree" });
    useFocusStore.setState({ focused: "editor" });
    useNavigationStore.setState({ activeTab: "files" });
    useSearchStore.setState(NEW_SEARCH);
    setup = await createAppRenderer({ width: 110, height: 30, kittyKeyboard: true });
    root = createRoot(setup.renderer);
    act(() => root.render(<App onExit={() => {}} />));
    await settle();
    await setup.mockMouse.click(4, 6);
    await settle();
  });
  afterEach(() => {
    act(() => root.unmount());
    setup.renderer.destroy();
    fs.rmSync(project, { recursive: true, force: true });
    useNavigationWidthStore.setState({ navigationWidth: DEFAULT_NAVIGATION_WIDTH });
    useNavigationStore.setState({ activeTab: "files" });
    useSearchStore.setState(NEW_SEARCH);
    editor().closeAll();
  });
  afterAll(() => useTreeStore.getState().openFolder(process.cwd()));

  it("searches while typing, right after the tab is opened", async () => {
    expect(view()).toEqual(["Search", "Aa ab .*", "···"]);
    await type("one");
    await waitFor(() => view().length > 3);
    expect(view()).toEqual([
      "Search",
      "one Aa ab .*",
      "···",
      "3 results in 1 file",
      "▾▾",
      "▾ one.ts alpha 3",
      "const one = 1;",
      "const two = one;",
      "export { One };",
    ]);
    expect(backgroundAt(find("one = 1"))).toBe(palette.marked);
    await type("xyz");
    await waitFor(() => view()[3] === "no results");
    for (let i = 0; i < 6; i++) setup.mockInput.pressBackspace();
    await settle();
    expect(view()).toEqual(["Search", "Aa ab .*", "···"]);
  });

  it("shows the number of results on its tab, also from other tabs and with collapsed files", async () => {
    /** The top right corner of the search tab. */
    const corner = () => lines()[5].slice(1, 9);
    expect(corner()).not.toMatch(/\d/);
    await type("one");
    await waitFor(() => corner().endsWith(" 3 "));
    expect(backgroundAt({ x: 8, y: 5 })).toBe(palette.accent);
    await click("▾▾");
    expect(corner()).toEndWith(" 3 ");
    act(() => useNavigationStore.setState({ activeTab: "files" }));
    await settle();
    expect(corner()).toEndWith(" 3 ");
    act(() => useNavigationStore.setState({ activeTab: "search" }));
    await settle();

    fs.writeFileSync(path.join(project, "many.ts"), "one ".repeat(200));
    setup.mockInput.pressEnter();
    await waitFor(() => corner().endsWith(" 99+ "));
    await type("xyz");
    await waitFor(() => !/\d/.test(corner()));
    for (let i = 0; i < 6; i++) setup.mockInput.pressBackspace();
    await settle();
    expect(corner()).not.toMatch(/\d/);
  });

  it("changes how it searches with the three buttons", async () => {
    await type("One");
    await waitFor(() => view()[3] === "3 results in 1 file");
    await click("Aa");
    await waitFor(() => view()[3] === "1 result in 1 file");
    expect(backgroundAt(find("Aa"))).toBe(palette.marked);
    await click("Aa");
    await click("ab");
    await click(".*");
    expect(options()).toMatchObject({ matchCase: false, matchWord: true, useRegExp: true });
    await type("(");
    await waitFor(() => view()[3].startsWith("Invalid regular expression"));
    await type("|two)");
    await waitFor(() => view().includes("const two = one;"));
    expect(options().query).toBe("One(|two)");
  });

  it("opens fields for files to include and exclude, and Tab moves between all fields", async () => {
    await click("···");
    expect(view()).toEqual(["Search", "Aa ab .*", "···", "Files to include", "Files to exclude"]);
    await type("*.md");
    setup.mockInput.pressTab();
    await settle();
    await type("alpha");
    setup.mockInput.pressTab();
    await settle();
    await type("t");
    expect(options()).toMatchObject({ query: "t", include: "*.md", exclude: "alpha" });
    await waitFor(() => view().some((line) => line.startsWith("▾ README.md")));
    expect(view().filter((line) => line.startsWith("▾ "))).toHaveLength(1);
    setup.mockInput.pressTab({ shift: true });
    await settle();
    await type("2");
    expect(options().exclude).toBe("alpha2");
    await click("Files to include", 1);
    await type("x");
    expect(options().include).toContain("x");
    await click("···");
    expect(view()[2]).toEndWith("···");
    expect(view().some((line) => line.startsWith("Files to"))).toBe(false);
    // Still colored, because the hidden patterns count.
    expect(backgroundAt(find("···"))).toBe(palette.marked);
    await type("i");
    expect(options().query).toBe("ti");
  });

  it("opens a result in a peek tab with the match selected, also on a double-click", async () => {
    await type("one");
    await waitFor(() => view().length > 3);
    await click("const two");
    const file = path.join(project, "alpha/one.ts");
    expect(editor()).toMatchObject({ activePath: file, peekPath: file, carets: {} });
    await settle();
    const row = lines().findIndex((line) => line.slice(width()).includes("const two = one;"));
    const x = lines()[row].lastIndexOf("one;");
    expect(backgroundAt({ x, y: row })).not.toBe(backgroundAt({ x: x - 2, y: row }));
    expect(backgroundAt({ x: x + 2, y: row })).toBe(backgroundAt({ x, y: row }));
    expect(backgroundAt({ x: x + 3, y: row })).toBe(backgroundAt({ x: x - 2, y: row }));
    // The field keeps the keys.
    await type("1");
    expect(options().query).toBe("one1");
    setup.mockInput.pressBackspace();
    await waitFor(() => view().length > 3);
    const { x: column, y } = find("export {");
    await setup.mockMouse.doubleClick(column, y);
    await settle();
    expect(editor()).toMatchObject({ activePath: file, peekPath: file });
    act(() => editor().keep(file));
    await click("const two");
    expect(editor()).toMatchObject({ activePath: file, peekPath: null });
  });

  it("hides the results of a file, and searches again on Enter", async () => {
    await type("two");
    await waitFor(() => view().length > 3);
    await click(" ▾ ");
    expect(view().slice(4)).toEqual(["▸▸", "▸ one.ts alpha 1"]);
    await click(" ▸ ");
    expect(view()).toHaveLength(7);
    fs.writeFileSync(path.join(project, "b.ts"), "two two");
    await settle(SEARCH_DELAY_MS + 200);
    expect(view()[3]).toBe("1 result in 1 file");
    setup.mockInput.pressEnter();
    await waitFor(() => view()[3] === "3 results in 2 files");
  });

  it("collapses and expands all files with the button in the line above them", async () => {
    fs.writeFileSync(path.join(project, "b.ts"), "two two");
    await type("two");
    await waitFor(() => view()[3] === "3 results in 2 files");
    const open = view().slice(4);
    expect(find("▾▾").y).toBe(find("3 results").y + 1);
    await click("▾▾");
    expect(view().slice(4)).toEqual(["▸▸", "▸ one.ts alpha 1", "▸ b.ts 2"]);
    await click(" ▸ ");
    // One open file is enough to collapse all again.
    expect(view().slice(4)).toEqual(["▾▾", "▾ one.ts alpha 1", "const two = one;", "▸ b.ts 2"]);
    await click("▾▾");
    await click("▸▸");
    expect(view().slice(4)).toEqual(open);
  });

  it("leaves a line empty between the fields for files and the number of results", async () => {
    await type("one");
    await waitFor(() => view()[3] === "3 results in 1 file");
    expect(find("3 results").y).toBe(find("···").y + 1);
    await click("···");
    // The label, its field and the empty line.
    expect(find("3 results").y).toBe(find("Files to exclude").y + 3);
  });

  it("wraps the number of results in a narrow panel", async () => {
    act(() => useNavigationWidthStore.setState({ navigationWidth: MIN_NAVIGATION_WIDTH }));
    await type("one");
    await waitFor(() => view().includes("▾▾"));
    const start = view().findIndex((line) => line.startsWith("3 results"));
    expect(view().slice(start, view().indexOf("▾▾")).join(" ")).toBe("3 results in 1 file");
  });

  it("stops a runaway expression when the query changes", async () => {
    // Each line takes about half a second.
    fs.writeFileSync(path.join(project, "b.ts"), `${"a".repeat(5000)}b two\n`.repeat(100));
    await click(".*");
    await type("(.*.*.*.*)*x");
    await settle(SEARCH_DELAY_MS + 200);
    act(() => useSearchStore.getState().setOptions({ query: "two" }));
    await waitFor(() => view()[3] === "101 results in 2 files");
  });

  it("names the buttons in tooltips, which cover the fields below", async () => {
    act(() => useSearchStore.getState().toggleDetails());
    await settle();
    for (const [icon, name] of [[".*", "Use regular expression"], ["···", "Toggle search details"]]) {
      const { x, y } = find(icon);
      await setup.mockMouse.moveTo(x, y);
      await settle(TOOLTIP_DELAY_MS + 100);
      const { x: left, y: top } = { x: lines()[y + 2].indexOf(`│ ${name}`), y: y + 1 };
      const frame = lines().slice(top, top + 3).map((line) => line.slice(left, left + name.length + 4));
      const edge = "─".repeat(name.length + 2);
      expect(setup.renderer.getCursorState().visible).toBe(false);
      expect(frame).toEqual([`╭${edge}╮`, `│ ${name} │`, `╰${edge}╯`]);
      await setup.mockMouse.moveTo(80, 20);
      await settle();
      expect(setup.captureCharFrame()).not.toContain(name);
      expect(setup.renderer.getCursorState().visible).toBe(true);
    }
  }, 10_000);

  it("centers the buttons that have a row of their own", async () => {
    /** How far the middle of a text is from the middle of the content. */
    const offset = (text: string) => Math.abs(find(text).x + text.length / 2 - (9 + width() - 1) / 2);
    await type("two");
    await waitFor(() => view().length > 3);
    for (const navigationWidth of [DEFAULT_NAVIGATION_WIDTH, MIN_NAVIGATION_WIDTH]) {
      act(() => useNavigationWidthStore.setState({ navigationWidth }));
      await settle();
      expect(offset("···")).toBeLessThanOrEqual(0.5);
      expect(offset("▾▾")).toBeLessThanOrEqual(0.5);
    }
    // In the narrow panel, these are below the field.
    expect(offset("Aa  ab  .*")).toBeLessThanOrEqual(0.5);
  });

  it("moves the buttons below the field in a narrow panel", async () => {
    act(() => useNavigationWidthStore.setState({ navigationWidth: MIN_NAVIGATION_WIDTH }));
    await settle();
    expect(find("Aa").y).toBe(find("Search").y + 2);
    act(() => useNavigationWidthStore.setState({ navigationWidth: DEFAULT_NAVIGATION_WIDTH }));
    await settle();
    expect(find("Aa").y).toBe(find("Search").y + 1);
  });
});
