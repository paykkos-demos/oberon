import { afterEach, describe, expect, it } from "bun:test";
import { TextAttributes } from "@opentui/core";
import type { Definition, TextPosition } from "../src/language/find-definition";
import { mountEditor, type EditorHarness } from "./utils/editor-harness";

const CTRL_DOWN = "\x1b[57442;5u";
const CTRL_UP = "\x1b[57442;5:3u";
const CTRL_UP_FROM_WEZTERM = "\x1b[57442;1:3u";
const LINE = "日本(); greet(name);";
const TARGET = { path: "/lib.ts", position: { line: 4, character: 2 } };
const ctrl = { ctrl: true };

let editor: EditorHarness;
let asked: TextPosition[];
afterEach(() => editor.unmount());

/** Knows one definition: that of `greet`. */
function answer(position: TextPosition): Definition | null {
  const start = LINE.indexOf("greet");
  if (position.line !== 0 || position.character < start || position.character >= start + 5) return null;
  return { origin: { start: { line: 0, character: start }, end: { line: 0, character: start + 5 } }, ...TARGET };
}

async function open(delay = 0, name = "a.ts") {
  asked = [];
  editor = await mountEditor({
    tabs: [{ path: `/${name}`, name, filetype: "typescript", content: `${LINE}\n\nplain` }],
    activePath: `/${name}`,
    findDefinition: async (_, position) => {
      asked.push(position);
      if (delay > 0) await Bun.sleep(delay);
      return answer(position);
    },
  });
  await Bun.sleep(200);
  const rows = editor.frame().split("\n");
  const y = rows.findIndex((row) => row.includes("greet"));
  return { x: Bun.stringWidth(rows[y].slice(0, rows[y].indexOf("greet"))), y };
}

const underlined = () =>
  editor.spans().lines.flatMap((line) => line.spans)
    .filter((span) => (span.attributes & TextAttributes.UNDERLINE) !== 0)
    .map((span) => span.text).join("");

describe("Definition links in the editor", () => {
  it("underlines a name with a definition only while Ctrl is held", async () => {
    const { x, y } = await open();
    await editor.hover(x + 1, y);
    expect(underlined()).toBe("");
    expect(asked).toEqual([]);
    await editor.sendKeys(CTRL_DOWN);
    expect(underlined()).toBe("greet");
    await editor.sendKeys(CTRL_UP);
    expect(underlined()).toBe("");
    await editor.hover(x + 4, y, ctrl);
    expect(underlined()).toBe("greet");
    await editor.hover(x + 5, y, ctrl);
    expect(underlined()).toBe("");
  });

  it("removes the underline when Ctrl is released after hovering with Ctrl held", async () => {
    const { x, y } = await open();
    for (const release of [CTRL_UP, CTRL_UP_FROM_WEZTERM]) {
      await editor.hover(x + 1, y);
      await editor.hover(x + 2, y, ctrl);
      expect(underlined()).toBe("greet");
      await editor.sendKeys(release);
      expect(underlined()).toBe("");
    }
  });

  it("keeps the text and a scrolled view as they are when only Ctrl is pressed", async () => {
    await open();
    const lines = Array.from({ length: 100 }, (_, i) => `const n${i} = ${i};`).join("\n");
    await editor.setProps({ tabs: [{ path: "/b.ts", name: "b.ts", filetype: "typescript", content: lines }], activePath: "/b.ts" });
    for (let i = 0; i < 10; i++) await editor.scroll(20, 10, "down");
    const before = editor.frame();
    expect(before).not.toContain("const n0 ");
    await editor.sendKeys(CTRL_DOWN + CTRL_UP_FROM_WEZTERM);
    expect(editor.frame()).toBe(before);
  });

  it("asks once per name", async () => {
    const { x, y } = await open();
    for (let i = 0; i < 5; i++) await editor.hover(x + i, y, ctrl);
    expect(asked).toHaveLength(1);
  });

  it("opens the definition on Ctrl+click only, without moving the caret", async () => {
    const { x, y } = await open();
    await editor.click(x, y);
    expect(editor.calls().onOpenDefinition).toEqual([]);
    await editor.hover(x + 7, y, ctrl);
    await editor.click(x + 7, y, ctrl);
    expect(editor.calls().onOpenDefinition).toEqual([]);
    await editor.click(x + 2, y, ctrl);
    expect(editor.calls().onOpenDefinition).toEqual([TARGET]);
    await editor.type("X");
    expect(editor.calls().onContent.at(-1)).toStartWith("日本(); Xgreet");
  });

  it("opens the definition when the answer comes after the click", async () => {
    const { x, y } = await open(250);
    await editor.click(x, y, ctrl);
    expect(editor.calls().onOpenDefinition).toEqual([]);
    await Bun.sleep(250);
    expect(editor.calls().onOpenDefinition).toEqual([TARGET]);
  });

  it("drops a late answer once the pointer or a key moved on", async () => {
    const { x, y } = await open(250);
    await editor.hover(x, y, ctrl);
    await editor.hover(x + 5, y + 2, ctrl);
    await Bun.sleep(300);
    expect(underlined()).toBe("");
    await editor.click(x, y, ctrl);
    await editor.sendKeys("\x1b[B");
    await Bun.sleep(300);
    expect(editor.calls().onOpenDefinition).toEqual([]);
  });

  it("does nothing after a drag, or in other file types", async () => {
    const { x, y } = await open();
    await editor.press(x, y, ctrl);
    await editor.dragTo(x + 3, y, ctrl);
    await editor.release(x + 3, y, ctrl);
    expect(editor.calls().onOpenDefinition).toEqual([]);
    await editor.unmount();
    const other = await open(0, "a.css");
    await editor.click(other.x, other.y, ctrl);
    expect(asked).toEqual([]);
  });

  it("jumps to a position, in the open file and in another one", async () => {
    await open();
    const lines = Array.from({ length: 100 }, (_, i) => `const n${i} = ${i};`).join("\n");
    const tabs = [{ path: "/b.ts", name: "b.ts", filetype: "typescript", content: lines }];
    await editor.setProps({ tabs, activePath: "/b.ts", reveal: { path: "/b.ts", position: { line: 70, character: 6 } } });
    expect(editor.frame()).toContain("const n70 ");
    expect(editor.caretVisible()).toBe(true);
    await editor.setProps({ reveal: { path: "/b.ts", position: { line: 3, character: 6 } } });
    expect(editor.frame()).toContain("const n3 ");
    expect(editor.frame()).not.toContain("const n70 ");
    await editor.setProps({ reveal: null });
    await editor.type("X");
    expect(editor.calls().onContent.at(-1)).toContain("const Xn3 = 3;");
  });
});
