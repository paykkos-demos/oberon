import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { MouseButtons, type MouseButton, type TestRendererSetup } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { App } from "../src/app/App";
import { useFocusStore } from "../src/app/focus-store";
import { useViewStore } from "../src/app/view-store";
import { useEditorStore } from "../src/editor/editor-store";
import { RENAME_FIELD_ID, useRenameStore } from "../src/file-tree/rename-store";
import { useSelectionStore } from "../src/file-tree/selection-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { useContextMenuStore } from "../src/menus/context-menu-store";
import { useNavigationStore } from "../src/navigation/navigation-store";
import { memoryClipboard, readClipboard, setClipboard } from "../src/shared/clipboard";
import { useErrorStore } from "../src/shared/error-store";
import { createAppRenderer } from "./utils/app-renderer";
import { createTempProject } from "./utils/temp-project";

const [ALL, COPY, PASTE, CUT, REDO, UNDO] = ["\x01", "\x03", "\x16", "\x18", "\x19", "\x1a"];
const LONG = Array.from({ length: 80 }, (_, i) => `const line${i} = ${i};`).join("\n");

describe("Rename", () => {
  let project: string;
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  const at = (name: string) => path.join(project, name);
  const settle = async () => {
    await Bun.sleep(90);
    await setup.flush();
  };
  const run = async (action: () => void) => {
    act(action);
    await settle();
  };
  const send = async (...keys: string[]) => {
    for (const key of keys) {
      setup.renderer.stdin.emit("data", Buffer.from(key));
      await settle();
    }
  };
  const type = async (text: string) => {
    await setup.mockInput.typeText(text);
    await settle();
  };
  const frame = () => setup.captureCharFrame();
  const click = async (text: string, button: MouseButton = MouseButtons.LEFT, last = false) => {
    const lines = frame().split("\n");
    const isMatch = (line: string) => line.includes(text);
    const y = last ? lines.findLastIndex(isMatch) : lines.findIndex(isMatch);
    expect([text, y >= 0]).toEqual([text, true]);
    await setup.mockMouse.click(lines[y].indexOf(text), y, button);
    await settle();
  };
  const startRename = async (row: string) => {
    // The tabs, which can have the same name, are above the rows.
    await click(row, MouseButtons.RIGHT, true);
    await click("Rename");
  };
  const rename = () => useRenameStore.getState();
  const editor = () => useEditorStore.getState();
  const tree = () => useTreeStore.getState();
  const menuIds = () => useContextMenuStore.getState().items.map((item) => item.id);

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    setClipboard(memoryClipboard());
    project = createTempProject();
    fs.writeFileSync(at("alpha/long.ts"), LONG);
    editor().closeAll();
    rename().close();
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
      useErrorStore.getState().closeError();
      rename().close();
      root.unmount();
    });
    setup.renderer.destroy();
    tree().openFolder(process.cwd());
    fs.rmSync(project, { recursive: true });
  });
  afterAll(() => editor().closeAll());

  it("shows the item and its path, and renames it on disk", async () => {
    await run(() => tree().toggle(at("alpha")));
    await startRename("one.ts");
    expect(frame()).toContain("rename file");
    expect(frame()).toMatch(/File\s+one\.ts/);
    expect(frame()).toMatch(/Path\s+\.\/alpha\/one\.ts/);
    expect(frame()).toContain("New name");
    expect(rename().name).toBe("one.ts");
    // The name without its extension is selected.
    await type("first");
    expect(rename().name).toBe("first.ts");
    await click("Rename");
    expect(rename().target).toBeNull();
    expect(fs.readdirSync(at("alpha")).sort()).toEqual(["first.ts", "inner", "long.ts"]);
    expect(frame()).toContain("first.ts");
    expect(frame()).not.toContain("one.ts");
    expect([...useSelectionStore.getState().selected]).toEqual([at("alpha/first.ts")]);
    expect(editor().tabs).toEqual([]);
  });

  it("changes nothing on Abort or Escape, and a click outside does not close it", async () => {
    await startRename("b.ts");
    await type("x");
    await setup.mockMouse.click(1, 28);
    await settle();
    expect(rename().target?.path).toBe(at("b.ts"));
    await click("Abort");
    expect(rename().target).toBeNull();
    await startRename("b.ts");
    await type("x");
    await send("\x1b");
    expect(rename().target).toBeNull();
    expect(fs.existsSync(at("b.ts"))).toBe(true);
    await type("y");
    expect(fs.readdirSync(project)).toContain("b.ts");
  });

  it("is only offered for a single item that is not the open folder", async () => {
    await click("b.ts", MouseButtons.RIGHT);
    expect(menuIds()).toContain("rename");
    await send("\x1b");
    await click(path.basename(project), MouseButtons.RIGHT);
    expect(menuIds()).toEqual(["open", "new", "move", "info"]);
    await run(() => useContextMenuStore.getState().closeMenu());
    await run(() => useSelectionStore.setState({ selected: new Set([at("b.ts"), at("README.md")]) }));
    await click("b.ts", MouseButtons.RIGHT);
    expect(menuIds()).toEqual(["open", "delete", "move"]);
  });

  it("explains a bad name and one that exists, and lets you try again", async () => {
    await startRename("b.ts");
    await click("Rename");
    expect(rename().target).not.toBeNull();
    await send(ALL, CUT);
    expect(frame()).toContain("Enter a name.");
    await type("a/b");
    expect(frame()).toContain("cannot contain slashes");
    await click("Rename");
    expect(rename().target).not.toBeNull();
    await send(ALL);
    await type("README.md");
    await click("Rename");
    expect(frame()).toContain("already exists");
    expect(fs.readFileSync(at("README.md"), "utf8")).toStartWith("# Title");
    expect(fs.readFileSync(at("b.ts"), "utf8")).toBe("const b = 1;\n");
    await type("x");
    expect(frame()).not.toContain("already exists");
    await click("Rename");
    expect(fs.existsSync(at("README.mdx"))).toBe(true);
  });

  it("has undo, the clipboard and the context menu of texts", async () => {
    await startRename("b.ts");
    await type("word");
    await send(UNDO);
    expect(rename().name).toBe("b.ts");
    await send(REDO);
    expect(rename().name).toBe("word.ts");
    await send(ALL, COPY);
    expect(await readClipboard()).toBe("word.ts");
    await send(CUT, PASTE, PASTE);
    expect(rename().name).toBe("word.tsword.ts");
    await click("word.tsword.ts", MouseButtons.RIGHT);
    expect(menuIds()).toEqual(["paste", "select-all"]);
    await click("Select All");
    await type("z");
    expect(rename().name).toBe("z");
    await act(() => setup.mockInput.pasteBracketedText("q"));
    await settle();
    expect(rename().name).toBe("zq");
    expect(editor().tabs).toEqual([]);
    expect(useSelectionStore.getState().selected.size).toBe(1);
  });

  it("shows the caret in the field, but not through a menu or another modal", async () => {
    const caret = () => setup.renderer.getCursorState();
    /** The column of the caret in the field. */
    const column = () => caret().x - setup.renderer.root.findDescendantById(RENAME_FIELD_ID)!.x - 1;
    await click("b.ts", MouseButtons.RIGHT);
    expect(caret().visible).toBe(false);
    await click("Rename");
    expect([caret().visible, column()]).toEqual([true, 1]);
    await type("word");
    expect([caret().visible, column()]).toEqual([true, 4]);
    await click("word.ts");
    expect([caret().visible, column()]).toEqual([true, 0]);
    await click("word.ts", MouseButtons.RIGHT);
    expect(caret().visible).toBe(false);
    await send("\x1b");
    expect(caret().visible).toBe(true);
    await run(() => useErrorStore.getState().showError({ label: "oops", text: "An error" }));
    expect(caret().visible).toBe(false);
    await click("OK");
    expect(caret().visible).toBe(true);
    await click("Abort");
    expect(caret().visible).toBe(false);
  });

  it("keeps the text while another modal is in front", async () => {
    await startRename("b.ts");
    await type("word");
    await run(() => useErrorStore.getState().showError({ label: "oops", text: "An error" }));
    expect(frame()).not.toContain("New name");
    await type("lost");
    await click("OK");
    expect(frame()).toContain("New name");
    expect(rename().name).toBe("word.ts");
  });

  it("keeps the unsaved text, undo, caret and view of an open tab, and its new language", async () => {
    await run(() => {
      editor().open(at("alpha/long.ts"));
      useFocusStore.setState({ focused: "editor" });
    });
    await type("X");
    await run(() => editor().openAt(at("alpha/long.ts"), { line: 60, character: 3 }));
    await type("Y");
    const text = editor().tabs[0].content;
    expect(text).toContain("conYst line60");
    expect(frame()).toContain("line60 ");

    await startRename("long.ts");
    await type("moved");
    await send("\x1b[F", "\x7f", "\x7f");
    await type("md");
    await click("Rename");
    const file = at("alpha/moved.md");
    expect(fs.readFileSync(file, "utf8")).toBe(LONG);
    expect(editor()).toMatchObject({ activePath: file, tabs: [{ path: file, name: "moved.md", filetype: "markdown", content: text }] });
    expect(frame()).toContain("line60 ");
    await run(() => useFocusStore.setState({ focused: "editor" }));
    await type("Z");
    expect(editor().tabs[0].content).toContain("conYZst line60");
    await send(UNDO, UNDO, UNDO);
    expect(editor().tabs[0].content).toBe(LONG);
  });

  it("moves the tabs in a renamed folder, and keeps its folders open or closed", async () => {
    await run(() => {
      tree().toggle(at("alpha"));
      tree().toggle(at("alpha/inner"));
      editor().open(at("alpha/inner/deep.ts"));
      editor().open(at("b.ts"));
      editor().peek(at("alpha/one.ts"));
    });
    await startRename("alpha");
    expect(frame()).toContain("rename folder");
    await type("beta");
    await click("Rename");
    expect(editor().tabs.map((tab) => tab.path)).toEqual([at("beta/inner/deep.ts"), at("b.ts"), at("beta/one.ts")]);
    expect(editor()).toMatchObject({ activePath: at("beta/one.ts"), peekPath: at("beta/one.ts") });
    expect([...tree().openPaths].sort()).toEqual([project, at("beta"), at("beta/inner")]);
    expect(tree().entries.map((entry) => entry.path)).toContain(at("beta/inner/deep.ts"));
    expect([...useSelectionStore.getState().selected]).toEqual([at("beta")]);

    // The folder is watched under its new path.
    fs.writeFileSync(at("beta/new.ts"), "");
    for (let i = 0; i < 40 && !frame().includes("new.ts"); i++) await settle();
    expect(frame()).toContain("new.ts");

    // A closed folder stays closed, although it has the file of the active tab.
    await run(() => tree().toggle(at("beta")));
    await startRename("beta");
    await type("gamma");
    await click("Rename");
    expect(tree().openPaths.has(at("gamma"))).toBe(false);
    expect([...useSelectionStore.getState().selected]).toEqual([at("gamma")]);
    expect(editor().activePath).toBe(at("gamma/one.ts"));
  });

  it("does not take the path of a tab whose file is gone", async () => {
    await run(() => editor().open(at("README.md")));
    fs.rmSync(at("README.md"));
    for (let i = 0; i < 40 && tree().entries.some((entry) => entry.name === "README.md"); i++) await settle();
    await startRename("b.ts");
    await send(ALL);
    await type("README.md");
    await click("Rename");
    expect(frame()).toContain("is still open");
    expect(fs.existsSync(at("b.ts"))).toBe(true);
  });

  it("fits into a low window", async () => {
    setup.resize(60, 16);
    await settle();
    await startRename("b.ts");
    for (const text of ["New name", "Rename", "Abort"]) expect(frame()).toContain(text);
  });
});
