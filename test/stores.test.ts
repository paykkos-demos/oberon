import { beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { useContextMenuStore } from "../src/menus/context-menu-store";
import { useEditorStore } from "../src/editor/editor-store";
import { useMenuBarStore } from "../src/menus/menu-bar-store";
import { useSelectionStore } from "../src/file-tree/selection-store";

describe("selection store", () => {
  const order = ["a", "b", "c", "d"];
  const store = () => useSelectionStore.getState();
  const selected = () => [...store().selectedPaths];

  beforeEach(() => useSelectionStore.setState({ selectedPaths: new Set(), cursorPath: null, anchorPath: null }));

  it("selects one row and moves the cursor to it", () => {
    store().select("b");
    expect(selected()).toEqual(["b"]);
    expect(store().cursorPath).toBe("b");
  });

  it("extends from the anchor in both directions", () => {
    store().select("c");
    store().extend("d", order);
    expect(selected()).toEqual(["c", "d"]);
    store().extend("a", order);
    expect(selected()).toEqual(["a", "b", "c"]);
    expect(store().cursorPath).toBe("a");
  });

  it("selects just the row when the anchor is gone", () => {
    store().select("gone");
    store().extend("b", order);
    expect(selected()).toEqual(["b"]);
    expect(store().anchorPath).toBe("b");
  });

  it("toggles rows", () => {
    store().toggle("a");
    store().toggle("c");
    store().toggle("a");
    expect(selected()).toEqual(["c"]);
  });

  it("clears the selection but keeps the cursor", () => {
    store().select("b");
    store().clear();
    expect(selected()).toEqual([]);
    expect(store().cursorPath).toBe("b");
  });

  it("moves the cursor and stops at both ends", () => {
    store().moveCursor(1, order);
    expect(store().cursorPath).toBe("a");
    store().moveCursor(-1, order);
    expect(store().cursorPath).toBe("a");
    store().moveCursor(9, order);
    expect(store().cursorPath).toBe("d");
    useSelectionStore.setState({ cursorPath: null });
    store().moveCursor(-1, order);
    expect(store().cursorPath).toBe("d");
  });
});

describe("editor store", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oberon-editor-"));
  const file = (name: string, content: string) => {
    const full = path.join(dir, name);
    fs.writeFileSync(full, content);
    return full;
  };
  const a = file("a.ts", "const a = 1;");
  const b = file("b.md", "# b");
  const c = file("c.unknown", "c");
  const store = () => useEditorStore.getState();

  beforeEach(() => store().closeAll());

  it("opens a file once, with its language", () => {
    store().open(a);
    store().open(b);
    store().open(c);
    store().open(a);
    expect(store().tabs.map((tab) => [tab.name, tab.filetype, tab.content])).toEqual([
      ["a.ts", "typescript", "const a = 1;"],
      ["b.md", "markdown", "# b"],
      ["c.unknown", "text", "c"],
    ]);
    expect(store().activePath).toBe(a);
  });

  it("opens an unreadable file as an empty tab", () => {
    store().open(path.join(dir, "missing.ts"));
    expect(store().tabs[0]!.content).toBe("");
  });

  it("activates the neighbor of a closed tab and drops its positions", () => {
    for (const each of [a, b, c]) store().open(each);
    store().setScrollOffset(b, { x: 1, y: 2 });
    store().setCaret(b, { row: 3, col: 4 });
    store().activate(b);
    store().close(b);
    expect(store().activePath).toBe(c);
    expect(store().scrollOffsets).toEqual({});
    expect(store().carets).toEqual({});
    store().close(c);
    expect(store().activePath).toBe(a);
    store().close(a);
    expect(store().activePath).toBeNull();
  });

  it("ignores updates for files without a tab", () => {
    store().open(a);
    const before = store();
    store().setContent(b, "x");
    store().setScrollOffset(b, { x: 1, y: 1 });
    store().setCaret(b, { row: 1, col: 1 });
    store().activate(b);
    store().setContent(a, "const a = 1;");
    expect(store()).toBe(before);
  });
});

describe("menu stores", () => {
  for (const [name, useStore, open, count] of [
    ["menu bar", useMenuBarStore, () => useMenuBarStore.getState().openMenu(), 2],
    ["context menu", useContextMenuStore, () => useContextMenuStore.getState().openMenu(["a"], { x: 1, y: 2 }), 4],
  ] as const) {
    it(`wraps the ${name}'s highlight and resets it on close`, () => {
      open();
      expect(useStore.getState().open).toBe(true);
      useStore.getState().moveHighlight(-1);
      expect(useStore.getState().highlightedIndex).toBe(count - 1);
      useStore.getState().moveHighlight(1);
      expect(useStore.getState().highlightedIndex).toBe(0);
      useStore.getState().setHighlight(99);
      expect(useStore.getState().highlightedIndex).toBe(count - 1);
      useStore.getState().closeMenu();
      expect(useStore.getState()).toMatchObject({ open: false, highlightedIndex: 0 });
    });
  }

  it("remembers what the context menu was opened on", () => {
    useContextMenuStore.getState().openMenu(["a", "b"], { x: 3, y: 4 });
    expect(useContextMenuStore.getState()).toMatchObject({ targetPaths: ["a", "b"], anchor: { x: 3, y: 4 } });
    useContextMenuStore.getState().activate();
    expect(useContextMenuStore.getState()).toMatchObject({ open: false, targetPaths: [], anchor: null });
  });
});
