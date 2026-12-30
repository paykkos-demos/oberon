/**
 * Unit tests for scrolling while a mouse selection is dragged past the edge of
 * the text: the view follows on both axes and the selection grows with it.
 */
import { afterEach, describe, expect, it } from "bun:test";
import { mountEditor, type EditorHarness } from "./utils/editor-harness";
import type { EditorTab } from "../src/editor/editor-tab";

/** "000.001.002. ...": every four columns carry their own number. */
const ruler = Array.from({ length: 30 }, (_, i) => `${String(i).padStart(3, "0")}.`).join("");

function mockFile(lines: string[]): EditorTab {
  return { path: "/mock/wide.txt", name: "wide.txt", filetype: "text", content: lines.join("\n") };
}

describe("dragging a selection", () => {
  let harness: EditorHarness | null = null;

  afterEach(async () => {
    await harness?.unmount();
    harness = null;
  });

  async function mount(lines: string[], offsetX = 0): Promise<EditorHarness> {
    harness = await mountEditor({
      tabs: [mockFile(lines)],
      activePath: "/mock/wide.txt",
      scrollOffsets: { "/mock/wide.txt": { x: offsetX, y: 0 } },
    });
    return harness;
  }

  function cellOf(editor: EditorHarness, text: string): { x: number; y: number } {
    const rows = editor.frame().split("\n");
    const y = rows.findIndex((row) => row.includes(text));
    expect(y).toBeGreaterThanOrEqual(0);
    return { x: [...rows[y].slice(0, rows[y].indexOf(text))].length, y };
  }

  /** Hold the pointer still until the frame stops changing. */
  async function holdUntilStill(editor: EditorHarness, x: number, y: number): Promise<void> {
    let still = 0;
    for (let i = 0; i < 100 && still < 3; i++) {
      const before = editor.frame();
      await editor.dragTo(x, y);
      still = editor.frame() === before ? still + 1 : 0;
    }
    expect(still).toBe(3);
  }

  const lastContent = (editor: EditorHarness) => editor.calls().onContent.at(-1);

  it("follows to the right, up to the end of the line", async () => {
    const editor = await mount(Array.from({ length: 60 }, () => ruler));
    const start = cellOf(editor, "001.");
    await editor.press(start.x, start.y);
    await holdUntilStill(editor, 79, start.y);
    expect(editor.frame()).toContain("029.");
    expect(editor.frame()).not.toContain("001.");

    await editor.release(79, start.y);
    expect(editor.frame()).toContain("029.");
    await editor.type("Q");
    expect(lastContent(editor)!.split("\n")[0]).toBe("000.Q");
  });

  it("follows back to the left, up to the start of the line", async () => {
    const editor = await mount(Array.from({ length: 60 }, () => ruler), 40);
    expect(editor.frame()).not.toContain("001.");
    const start = cellOf(editor, "025.");
    await editor.press(start.x, start.y);
    await holdUntilStill(editor, 1, start.y);
    expect(editor.frame()).toContain("000.");

    await editor.release(1, start.y);
    await editor.type("Q");
    // The cell the drag started on belongs to the selection.
    expect(lastContent(editor)!.split("\n")[0]).toBe(`Q${ruler.slice(101)}`);
  });

  it("follows on both axes at once", async () => {
    const editor = await mount(Array.from({ length: 30 }, (_, i) => `${ruler}end${i + 1};`));
    const start = cellOf(editor, "001.");
    await editor.press(start.x, start.y);
    await holdUntilStill(editor, 79, 23);
    expect(editor.frame()).toContain("end30;");
    await editor.release(79, 23);
    await editor.type("Q");
    expect(lastContent(editor)).toBe("000.Q");
  });

  it("stops when the button is released or the pointer comes back", async () => {
    const editor = await mount(Array.from({ length: 60 }, () => ruler));
    const start = cellOf(editor, "001.");
    await editor.press(start.x, start.y);
    await editor.dragTo(79, start.y);
    await editor.dragTo(79, start.y);
    expect(editor.frame()).not.toContain("000.");
    await editor.dragTo(40, start.y);
    const inside = editor.frame();
    await editor.dragTo(40, start.y);
    expect(editor.frame()).toBe(inside);

    await editor.dragTo(79, start.y);
    await editor.release(79, start.y);
    const released = editor.frame();
    await editor.hover(79, start.y);
    await editor.hover(79, start.y);
    expect(editor.frame()).toBe(released);
    expect(released).not.toContain("029.");
  });

  it.each(["short line", ""])("scrolls to the longest line's end from the line %p", async (line) => {
    const editor = await mount([line, ...Array.from({ length: 60 }, () => ruler)]);
    const { x, y } = cellOf(editor, "000.");
    await editor.press(x, y - 1);
    await holdUntilStill(editor, 79, y - 1);
    expect(editor.frame()).toContain("029.");
    await editor.release(79, y - 1);
    expect(editor.frame()).toContain("029.");
    await editor.type("Q");
    expect(lastContent(editor)!.split("\n")[0]).toBe("Q");
  });

  it("keeps scrolling down while the pointer is past the end of short lines", async () => {
    const editor = await mount([ruler, ...Array.from({ length: 40 }, () => "short"), "last"]);
    const start = cellOf(editor, "001.");
    await editor.press(start.x, start.y);
    await editor.dragTo(79, 23);
    // The pointer now rests: a terminal sends nothing more.
    for (let i = 0; i < 25; i++) await editor.wait();
    expect(editor.frame()).toContain(" 42 ");
    await editor.release(79, 23);
    await editor.type("Q");
    expect(lastContent(editor)).toBe("000.Q");
  });

  it("keeps the view when a click on a line number clears the selection", async () => {
    const editor = await mount(Array.from({ length: 60 }, () => ruler));
    const start = cellOf(editor, "003.");
    await editor.press(start.x, start.y);
    for (let i = 0; i < 3; i++) await editor.dragTo(79, start.y);
    await editor.release(79, start.y);
    const firstRow = () => editor.frame().split("\n")[start.y];
    const before = firstRow();
    await editor.click(3, start.y + 2);
    expect(firstRow()).toBe(before);
  });

  it("does not scroll on a click on the last column", async () => {
    const editor = await mount(Array.from({ length: 60 }, () => ruler));
    const { y } = cellOf(editor, "000.");
    // The bar under the text starts and ends one column inside it.
    const right = cellOf(editor, "▶").x + 1;
    await editor.press(right, y);
    await editor.wait();
    expect(editor.frame()).toContain("000.");
    await editor.release(right, y);
  });
});

describe("resizing", () => {
  it.each([false, true])("keeps the view while the caret is out of sight (selection: %p)", async (withSelection) => {
    const lines = Array.from({ length: 60 }, (_, i) => `${i + 1}:`.padEnd(120, "-"));
    const editor = await mountEditor({ tabs: [mockFile(lines)], activePath: "/mock/wide.txt" });
    const topLine = () => Number(editor.frame().match(/│\s+(\d+)\s/)![1]);
    try {
      await editor.press(20, 6);
      if (withSelection) await editor.dragTo(30, 8);
      await editor.release(30, 8);
      for (let i = 0; i < 12; i++) await editor.scroll(20, 10, "down");
      for (let i = 0; i < 5; i++) await editor.scroll(20, 10, "right");
      expect(topLine()).toBe(13);
      await editor.resize(60, 18);
      expect(topLine()).toBe(13);
      await editor.resize(90, 30);
      expect(topLine()).toBe(13);
      expect(editor.frame()).not.toContain("13:");
      await editor.type("Q");
      expect(topLine()).toBeLessThan(13);
      expect(editor.caretVisible()).toBe(true);
    } finally {
      await editor.unmount();
    }
  });
});
