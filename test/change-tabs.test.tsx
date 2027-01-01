import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { rgbToHex, TextAttributes } from "@opentui/core";
import { createRoot } from "@opentui/react";
import type { TestRendererSetup } from "@opentui/core/testing";
import { App } from "../src/app/App";
import { useFocusStore } from "../src/app/focus-store";
import { useViewStore } from "../src/app/view-store";
import { useEditorStore } from "../src/editor/editor-store";
import { useSelectionStore } from "../src/file-tree/selection-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { useNavigationStore } from "../src/navigation/navigation-store";
import { readClipboard } from "../src/shared/clipboard";
import { NO_SELECTION } from "../src/shared/list-selection";
import { palette } from "../src/shared/theme";
import { useChangeSelectionStore } from "../src/version-control/change-selection";
import { createAppRenderer } from "./utils/app-renderer";
import { createTempProject } from "./utils/temp-project";

const LIST_WIDTH = 48;
const numbered = (count: number) => Array.from({ length: count }, (_, i) => `const n${i + 1} = ${i + 1};\n`);

describe("Tabs with changes", () => {
  let project: string;
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  const git = (...args: string[]) =>
    spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: project });
  const write = (name: string, text: string) => fs.writeFileSync(path.join(project, name), text);
  const editor = () => useEditorStore.getState();
  const tabs = () => editor().tabs.map((tab) => `${tab.name}${tab.changes ? ` ${tab.changes.group}` : ""}`);
  const settle = async () => {
    await Bun.sleep(110);
    await setup.flush();
  };
  const lines = () => setup.captureCharFrame().split("\n");
  /** The code panel, without its frame. */
  const panel = () => lines().slice(2, -3).map((line) => line.slice(LIST_WIDTH + 3, -3).trimEnd()).join("\n");
  const waitFor = async (isReady: () => boolean) => {
    for (let i = 0; i < 60 && !isReady(); i++) {
      await Bun.sleep(50);
      await setup.flush();
    }
    expect(isReady()).toBe(true);
  };
  const waitForText = (text: string) => waitFor(() => panel().includes(text));
  const find = (text: string, from = 0) => {
    const y = lines().findIndex((line) => line.includes(text, from));
    expect(y).toBeGreaterThanOrEqual(0);
    return { x: lines()[y].indexOf(text, from) + 1, y };
  };
  const click = async ({ x, y }: { x: number; y: number }, button: 0 | 2 = 0) => {
    await setup.mockMouse.click(x, y, button);
    await settle();
  };
  const sendKeys = (bytes: string) => {
    setup.renderer.stdin.emit("data", Buffer.from(bytes));
  };
  const spanAt = (text: string) =>
    setup.captureSpans().lines.flatMap(({ spans }) => spans).find((span) => span.text.includes(text))!;
  const inList = async (name: string) => {
    await waitFor(() => lines().some((line) => line.slice(0, LIST_WIDTH).includes(name)));
    return find(name);
  };

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    project = createTempProject();
    write("long.ts", numbered(200).join(""));
    git("add", ".");
    git("commit", "-qm", "all");
    editor().closeAll();
    useTreeStore.getState().openFolder(project);
    useViewStore.setState({ view: "code-tree" });
    useFocusStore.setState({ focused: "navigation" });
    useNavigationStore.setState({ activeTab: "version-control" });
    useChangeSelectionStore.setState(NO_SELECTION);
    setup = await createAppRenderer({ width: 120, height: 30, kittyKeyboard: true, exitOnCtrlC: false });
    root = createRoot(setup.renderer);
    act(() => root.render(<App onExit={() => {}} />));
    await settle();
  });
  afterEach(() => {
    act(() => root.unmount());
    setup.renderer.destroy();
    useNavigationStore.setState({ activeTab: "files" });
  });
  afterAll(() => {
    editor().closeAll();
    useTreeStore.getState().openFolder(process.cwd());
  });

  it("peeks at the changes with a click, and keeps them with a double-click", async () => {
    write("b.ts", "const b = 2;\nconst c = 3;\n");
    write("README.md", "# Other\n");
    await click(await inList("b.ts"));
    await waitForText("const c = 3;");
    expect(panel()).toMatch(/1 +- const b = 1;\n +1 \+ const b = 2;\n +2 \+ const c = 3;/);
    expect(panel()).toContain("1 change +2 -1");
    expect(spanAt("(changes)").attributes & TextAttributes.ITALIC).not.toBe(0);
    expect(useFocusStore.getState().focused).toBe("navigation");

    const readme = find("README.md");
    await click(readme);
    expect(tabs()).toEqual(["README.md unstaged"]);
    await click(readme);
    expect(editor().peekPath).toBeNull();
    await click(find("b.ts"));
    expect(tabs()).toEqual(["README.md unstaged", "b.ts unstaged"]);
  });

  it("stands beside the regular tab of the same file, and has one tab for each group", async () => {
    act(() => editor().open(path.join(project, "b.ts")));
    write("b.ts", "const b = 2;\n");
    git("add", "b.ts");
    write("b.ts", "const b = 3;\n");
    await inList("Staged");
    await waitFor(() => lines().filter((line) => line.slice(0, LIST_WIDTH).includes("b.ts")).length === 2);
    act(() => setup.mockInput.pressArrow("down"));
    act(() => setup.mockInput.pressEnter());
    await waitForText("const b = 2;");
    expect(panel()).toContain("- const b = 1;");
    act(() => setup.mockInput.pressArrow("down"));
    act(() => setup.mockInput.pressEnter());
    await waitForText("const b = 3;");
    expect(panel()).toContain("- const b = 2;");
    expect(tabs()).toEqual(["b.ts", "b.ts staged", "b.ts unstaged"]);
    expect(lines().join("\n")).toMatch(/b\.ts M.*b\.ts \(staged\) M.*b\.ts \(changes\) M/);
    await click(find("b.ts", LIST_WIDTH));
    expect(panel()).toContain("const b = 1;");
    expect(panel()).not.toContain("- const");
  });

  it("can be read and copied, but not changed", async () => {
    write("b.ts", "const b = 2;\n");
    await click(await inList("b.ts"));
    await waitForText("const b = 2;");
    const before = panel();
    await click(find("const b = 2;"));
    expect(useFocusStore.getState().focused).toBe("editor");
    await setup.mockInput.typeText("x y");
    await setup.mockInput.pasteBracketedText("pasted");
    for (const key of ["BACKSPACE", "DELETE", "RETURN", "TAB"] as const) setup.mockInput.pressKey(key);
    for (const key of ["x", "v", "z", "k", "u"]) setup.mockInput.pressKey(key, { ctrl: true });
    await settle();
    expect(panel()).toBe(before);
    expect(editor().peekPath).not.toBeNull();

    setup.mockInput.pressKey("a", { ctrl: true });
    setup.mockInput.pressKey("c", { ctrl: true });
    await settle();
    expect(await readClipboard()).toBe("const b = 1;\nconst b = 2;");
    await click(find("const b = 2;"), 2);
    const menu = lines().join("\n");
    expect(menu).toContain("Select All");
    expect(menu).toContain("Copy");
    expect(menu).not.toContain("Paste");
    expect(menu).not.toContain("Cut");
    setup.mockInput.pressEscape();
    await settle();
  });

  it("starts at the first change, goes from one to the next, and keeps its place", async () => {
    const text = numbered(200);
    text[99] = "const changed = 1;\n";
    text[149] = "const other = 1;\n";
    write("long.ts", text.join(""));
    await click(await inList("long.ts"));
    await waitForText("const changed");
    expect(panel()).toContain("const n97 = 97;");
    expect(panel()).not.toContain("const n96 = 96;");
    await click(find("↓"));
    await waitForText("const other");
    await click(find("↓"));
    await waitForText("const changed");
    sendKeys("\x1b[15;4~");
    await waitForText("const other");
    sendKeys("\x1b[15;3~");
    await waitForText("const changed");

    // Lines that another program adds above do not move the text.
    const row = find("const changed").y;
    write("long.ts", `const top = 1;\n${text.join("")}`);
    await waitForText("3 changes");
    expect(find("const changed").y).toBe(row);

    act(() => editor().keep(editor().activePath!));
    for (let i = 0; i < 5; i++) await setup.mockMouse.scroll(80, 12, "down");
    await settle();
    const scrolled = panel();
    act(() => editor().open(path.join(project, "b.ts")));
    await settle();
    await click(find("long.ts", LIST_WIDTH));
    await settle();
    expect(panel().split("\n").slice(2)).toEqual(scrolled.split("\n").slice(2));
  });

  it("follows the disk, until nothing is changed any more", async () => {
    write("b.ts", "const b = 2;\n");
    await click(await inList("b.ts"));
    await waitForText("const b = 2;");
    write("b.ts", "const b = 7;\n");
    await waitForText("const b = 7;");
    git("commit", "-qam", "done");
    await waitForText("no changes");
    expect(panel()).not.toContain("const b");
    write("b.ts", "const b = 8;\n");
    await waitForText("const b = 8;");
  });

  it("colors whole lines, and the code in them", async () => {
    write("b.ts", "const b = 2;\n");
    await click(await inList("b.ts"));
    await waitForText("const b = 2;");
    const y = find("const b = 2;").y;
    const rows = setup.captureSpans().lines;
    const greens = rows[y].spans.filter(({ bg }) => rgbToHex(bg).toLowerCase() === palette.diffAdded);
    expect(greens.reduce((sum, { width }) => sum + width, 0)).toBeGreaterThan(50);
    const reds = rows[y - 1].spans.filter(({ bg }) => rgbToHex(bg).toLowerCase() === palette.diffRemoved);
    expect(new Set(reds.map(({ fg }) => rgbToHex(fg))).size).toBeGreaterThan(3);
  });

  it("selects the file in the file tree", async () => {
    write("alpha/one.ts", "const one = 2;\n");
    await click(await inList("one.ts"));
    await waitForText("const one = 2;");
    expect([...useSelectionStore.getState().selected]).toEqual([path.join(project, "alpha/one.ts")]);
  });
});
