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
import { NEW_ITEM_FIELD_ID, useNewItemStore } from "../src/file-tree/new-item-store";
import { useSelectionStore } from "../src/file-tree/selection-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { useContextMenuStore } from "../src/menus/context-menu-store";
import { useNavigationStore } from "../src/navigation/navigation-store";
import { memoryClipboard, setClipboard } from "../src/shared/clipboard";
import { createAppRenderer } from "./utils/app-renderer";
import { createTempProject } from "./utils/temp-project";

const [ALL, UNDO] = ["\x01", "\x1a"];
const [ENTER, ESCAPE, UP, DOWN, RIGHT, LEFT] = ["\r", "\x1b", "\x1b[A", "\x1b[B", "\x1b[C", "\x1b[D"];

describe("New", () => {
  let project: string;
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  const at = (name: string) => path.join(project, name);
  const settle = async (ms = 60) => {
    await Bun.sleep(ms);
    await setup.flush();
  };
  const run = async (action: () => void) => {
    act(action);
    await settle();
  };
  const send = async (...keys: string[]) => {
    for (const key of keys) {
      setup.renderer.stdin.emit("data", Buffer.from(key));
      await settle(90);
    }
  };
  const type = async (text: string) => {
    await setup.mockInput.typeText(text);
    await settle();
  };
  const frame = () => setup.captureCharFrame();
  /** The last place of a text. The menus are left of the editor, whose empty state has no such texts. */
  const find = (text: string) => {
    const lines = frame().split("\n");
    const y = lines.findLastIndex((line) => line.includes(text));
    expect([text, y >= 0]).toEqual([text, true]);
    const x = lines[y].lastIndexOf(text);
    // The frame of a menu is only there to find the text.
    return { x: text.startsWith("│ ") ? x + 2 : x, y };
  };
  const click = async (text: string, button: MouseButton = MouseButtons.LEFT) => {
    const { x, y } = find(text);
    await setup.mockMouse.click(x, y, button);
    await settle();
  };
  const hover = async (text: string) => {
    const { x, y } = find(text);
    await setup.mockMouse.moveTo(x, y);
    await settle();
  };
  const startNew = async (row: string, kind: "File" | "Folder") => {
    await click(row, MouseButtons.RIGHT);
    await hover("New  ");
    await click(`│ ${kind} `);
  };
  const newItem = () => useNewItemStore.getState();
  const menu = () => useContextMenuStore.getState();
  const menuIds = () => menu().items.map((item) => item.id);
  const tree = () => useTreeStore.getState();
  const editor = () => useEditorStore.getState();
  const selected = () => [...useSelectionStore.getState().selected];

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    setClipboard(memoryClipboard());
    project = createTempProject();
    editor().closeAll();
    newItem().close();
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
      menu().closeMenu();
      newItem().close();
      root.unmount();
    });
    setup.renderer.destroy();
    tree().openFolder(process.cwd());
    fs.rmSync(project, { recursive: true });
  });
  afterAll(() => editor().closeAll());

  it("creates a file in a closed folder, which opens, and selects it", async () => {
    await startNew("alpha", "File");
    expect(frame()).toContain("new file");
    expect(frame()).toMatch(/Inside\s+alpha/);
    expect(frame()).toMatch(/Path\s+\.\/alpha/);
    expect(frame()).toContain("File name");
    expect(frame()).not.toContain("Enter a name.");
    await type("first.ts");
    await click("Create");
    expect(newItem().target).toBeNull();
    expect(fs.readFileSync(at("alpha/first.ts"), "utf8")).toBe("");
    expect(tree().openPaths.has(at("alpha"))).toBe(true);
    expect(frame()).toContain("first.ts");
    expect(selected()).toEqual([at("alpha/first.ts")]);
    expect(editor().tabs).toEqual([]);
  });

  it("creates a folder at the top, in the open folder", async () => {
    await startNew(path.basename(project), "Folder");
    expect(frame()).toContain("new folder");
    expect(frame()).toMatch(/Path\s+\.\/ /);
    await type("docs");
    await click("Create");
    expect(fs.statSync(at("docs")).isDirectory()).toBe(true);
    expect(selected()).toEqual([at("docs")]);
  });

  it("is only offered for a single folder", async () => {
    await click("alpha", MouseButtons.RIGHT);
    expect(menuIds()).toEqual(["open", "new", "rename", "delete", "move", "info"]);
    await send(ESCAPE);
    await click("b.ts", MouseButtons.RIGHT);
    expect(menuIds()).not.toContain("new");
    await send(ESCAPE);
    await run(() => useSelectionStore.setState({ selected: new Set([at("alpha"), at("Zeta")]) }));
    await click("alpha", MouseButtons.RIGHT);
    expect(menuIds()).toEqual(["open", "delete", "move"]);
  });

  it("opens the submenu beside its entry, and keeps it while the pointer crosses another one", async () => {
    await click("alpha", MouseButtons.RIGHT);
    await hover("New  ");
    const entry = find("New  ");
    const file = find("│ File ");
    expect(file.y).toBe(entry.y);
    expect(file.x).toBeGreaterThan(entry.x);
    await hover("Rename");
    expect(menu().isSubmenuOpen).toBe(true);
    await hover("│ Folder ");
    await settle(350);
    expect(menu()).toMatchObject({ isSubmenuOpen: true, submenuIndex: 1 });
    await hover("Rename");
    await settle(350);
    expect(menu()).toMatchObject({ isSubmenuOpen: false, highlightedIndex: 2 });
    // A click on the entry itself closes nothing.
    await click("New  ");
    expect(menu()).toMatchObject({ open: true, isSubmenuOpen: true });
    await setup.mockMouse.click(100, 28);
    await settle();
    expect(menu().open).toBe(false);
    expect(newItem().target).toBeNull();
  });

  it("has keys for the submenu", async () => {
    await click("alpha", MouseButtons.RIGHT);
    await send(RIGHT);
    expect(menu().isSubmenuOpen).toBe(false);
    await send(DOWN, RIGHT);
    expect(menu()).toMatchObject({ isSubmenuOpen: true, submenuIndex: 0 });
    await send(LEFT);
    expect(menu()).toMatchObject({ open: true, isSubmenuOpen: false, highlightedIndex: 1 });
    await send(ENTER, UP);
    expect(menu()).toMatchObject({ isSubmenuOpen: true, submenuIndex: 1 });
    await send(ENTER);
    expect(newItem().target).toEqual({ folder: at("alpha"), isDirectory: true });
  });

  it("puts the submenu on the left without space on the right", async () => {
    await run(() => menu().openMenu([at("alpha")], { x: 109, y: 28 }));
    await run(() => menu().setHighlight(1));
    expect(find("│ Folder ").x).toBeLessThan(find("New  ").x);
    expect(find("│ Folder ").y).toBe(find("Rename").y);
  });

  it("explains a bad name and one that exists, and lets you try again", async () => {
    await startNew("alpha", "File");
    await click("Create");
    expect(newItem().target).not.toBeNull();
    await type("a/b");
    expect(frame()).toContain("cannot contain slashes");
    await send(ALL);
    await type("one.ts");
    await click("Create");
    expect(frame()).toContain("already exists");
    expect(fs.readFileSync(at("alpha/one.ts"), "utf8")).toBe("const one = 1;\n");
    await type("x");
    expect(frame()).not.toContain("already exists");
    await send(UNDO);
    expect(newItem().name).not.toBe("one.tsx");
    await send(ALL);
    await type("two.ts");
    fs.rmSync(at("alpha"), { recursive: true });
    await click("Create");
    expect(frame()).toContain("no longer exists");
    expect(fs.existsSync(at("alpha"))).toBe(false);
  });

  it("creates nothing on Abort, and shows the caret in the empty field", async () => {
    await startNew("alpha", "File");
    const caret = setup.renderer.getCursorState();
    const field = setup.renderer.root.findDescendantById(NEW_ITEM_FIELD_ID)!;
    expect([caret.visible, caret.x - 1, caret.y - 1]).toEqual([true, field.x, field.y]);
    await type("x");
    await click("Abort");
    expect(newItem().target).toBeNull();
    await startNew("alpha", "File");
    await type("x");
    await send(ESCAPE);
    expect(newItem().target).toBeNull();
    expect(fs.readdirSync(at("alpha")).sort()).toEqual(["inner", "one.ts"]);
  });

  it("creates on Enter, but not with a bad name", async () => {
    await startNew("alpha", "File");
    await send(ENTER);
    await type("a/b");
    await send(ENTER);
    expect(newItem().target).not.toBeNull();
    await send(ALL);
    await type("two.ts");
    await send(ENTER);
    expect(newItem().target).toBeNull();
    expect(fs.existsSync(at("alpha/two.ts"))).toBe(true);
  });

  it("gives the keys to the field only while it has the focus", async () => {
    await startNew("alpha", "File");
    const field = () => setup.renderer.root.findDescendantById(NEW_ITEM_FIELD_ID)!;
    await type("x");
    await send("\t");
    await type("y");
    expect([newItem().name, setup.renderer.getCursorState().visible]).toEqual(["x", false]);
    await send("\x1b[Z");
    await type("z");
    expect([newItem().name, setup.renderer.getCursorState().visible]).toEqual(["xz", true]);
    await send("\t");
    // Without the margin of the app, as in all frames here.
    await setup.mockMouse.click(field().x - 1, field().y - 1);
    await settle();
    expect(setup.renderer.getCursorState().visible).toBe(true);
    // Create, Abort.
    await send("\t", "\t", ENTER);
    expect(newItem().target).toBeNull();
    expect(fs.existsSync(at("alpha/xz"))).toBe(false);
  });

  it("keeps the folder of a peek tab open", async () => {
    await run(() => editor().peek(at("alpha/one.ts")));
    await startNew("alpha", "File");
    await type("two.ts");
    await click("Create");
    await run(() => editor().peek(at("b.ts")));
    expect(tree().openPaths.has(at("alpha"))).toBe(true);
  });

  it("does not take the path of a tab whose file is gone", async () => {
    await run(() => editor().open(at("README.md")));
    fs.rmSync(at("README.md"));
    await startNew(path.basename(project), "File");
    await type("README.md");
    await click("Create");
    expect(frame()).toContain("is still open");
    expect(fs.existsSync(at("README.md"))).toBe(false);
  });

  it("fits into a low window", async () => {
    setup.resize(60, 16);
    await settle();
    await startNew("alpha", "Folder");
    for (const text of ["Folder name", "Create", "Abort"]) expect(frame()).toContain(text);
  });
});
