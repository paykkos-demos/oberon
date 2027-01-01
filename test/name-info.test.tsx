/** The info about a name that the pointer rests on, in the code editor panel. */
import { afterEach, describe, expect, it } from "bun:test";
import type { TextPosition } from "../src/language/find-definition";
import type { NameInfo } from "../src/language/find-info";
import { useOverlayStore } from "../src/shared/overlay-store";
import { mountEditor, type EditorHarness } from "./utils/editor-harness";

const LINE = "const sum = add(first, second);";
const SIGNATURE = "function add(a: number, b: number): number";
const DOCS = "Adds two **numbers**, see [the docs](https://example.com).\n\n*@param* `a` — The first\n\n*@returns* — the sum";
const SHOWN_MS = 1000;
const ESCAPE = "\x1b[27u";

describe("Info about names in the editor", () => {
  let editor: EditorHarness;
  let asked: TextPosition[] = [];
  afterEach(() => editor.unmount());

  const answer = (row: number, docs: string) => ({ line, character }: TextPosition): NameInfo | null => {
    const start = LINE.indexOf("add");
    if (line !== row || character < start || character >= start + 3) return null;
    return { range: { start: { line, character: start }, end: { line, character: start + 3 } }, signature: SIGNATURE, docs };
  };
  const open = async ({ row = 12, docs = DOCS, name = "a.ts", focused = true, width = 80 } = {}) => {
    asked = [];
    const find = answer(row, docs);
    editor = await mountEditor({
      tabs: [{ path: `/${name}`, name, filetype: "typescript", content: `${"\n".repeat(row)}${LINE}\n\nplain` }],
      activePath: `/${name}`,
      focused,
      width,
      findInfo: (_, position) => {
        asked.push(position);
        return Promise.resolve(find(position));
      },
    });
    const rows = editor.frame().split("\n");
    const y = rows.findIndex((each) => each.includes("add("));
    return { x: rows[y].indexOf("add("), y };
  };
  const isOpen = () => editor.frame().includes("function add");
  const rest = async (x: number, y: number) => {
    await editor.hover(x, y);
    await Bun.sleep(SHOWN_MS);
    await editor.wait();
  };

  it("appears above a name after 1 second, without dimming the app", async () => {
    const { x, y } = await open();
    await editor.hover(x, y);
    await Bun.sleep(600);
    await editor.hover(x + 1, y);
    expect(isOpen()).toBe(false);
    await Bun.sleep(300);
    await editor.wait();
    expect(isOpen()).toBe(true);
    expect(asked).toHaveLength(1);
    expect(useOverlayStore.getState().overlays).toHaveLength(0);
    const rows = editor.frame().split("\n");
    expect(rows[y]).toContain(LINE);
    expect(rows[y - 1]).toContain("╰");
    const text = rows.slice(0, y).map((row) => row.replace(/[│ ]+$/, "")).join("\n");
    expect(text).toContain("Adds two numbers, see the docs.");
    expect(text).toMatch(/@param a — The first\n.*@returns — the sum/);
  });

  it("goes below a name without space above", async () => {
    const { x, y } = await open({ row: 0 });
    await rest(x, y);
    expect(editor.frame().split("\n")[y + 1]).toContain("╭");
    expect(editor.frame().split("\n")[y]).toContain(LINE);
  });

  it("stays on the name and on the box, and closes elsewhere", async () => {
    const { x, y } = await open();
    await rest(x, y);
    await editor.hover(x + 2, y);
    expect(isOpen()).toBe(true);
    await editor.hover(x + 2, y - 1);
    await editor.hover(x + 2, y - 3);
    expect(isOpen()).toBe(true);
    await editor.click(x + 2, y - 3);
    expect(isOpen()).toBe(true);
    await editor.hover(x + 2, y);
    expect(isOpen()).toBe(true);
    await editor.hover(x + 6, y);
    expect(isOpen()).toBe(false);
    await rest(x, y);
    await editor.hover(x + 2, y - 2);
    await editor.hover(x + 2, y + 2);
    expect(isOpen()).toBe(false);
  });

  it.each<[string, (x: number, y: number) => Promise<void>]>([
    ["a key", () => editor.sendKeys(ESCAPE)],
    ["a click", (x, y) => editor.click(x, y)],
    ["the wheel", (x, y) => editor.scroll(x, y, "down")],
    ["a menu over the editor", () => editor.setProps({ isCovered: true })],
    ["a resize", () => editor.resize(80, 22)],
  ])("closes at %s", async (_, close) => {
    const { x, y } = await open();
    await rest(x, y);
    expect(isOpen()).toBe(true);
    await close(x, y);
    expect(isOpen()).toBe(false);
  });

  it("does not open if the pointer moves on in time, while dragging, or for other files", async () => {
    const { x, y } = await open();
    await editor.hover(x, y);
    await Bun.sleep(600);
    await rest(x, y + 1);
    expect(isOpen()).toBe(false);
    await editor.press(x, y);
    await editor.dragTo(x + 1, y);
    await Bun.sleep(SHOWN_MS);
    await editor.wait();
    expect(isOpen()).toBe(false);
    await editor.release(x + 1, y);
    await editor.unmount();
    const other = await open({ name: "a.py" });
    await rest(other.x, other.y);
    expect(asked).toEqual([]);
  });

  it("also works without the focus, and scrolls a long description inside the panel", async () => {
    const docs = Array.from({ length: 24 }, (_, index) => `- entry ${index}`).join("\n");
    const { x, y } = await open({ docs, focused: false, width: 40 });
    await rest(x, y);
    expect(isOpen()).toBe(true);
    expect(editor.frame()).toContain("entry 0");
    for (let i = 0; i < 24; i++) await editor.scroll(x + 1, y - 3, "down");
    expect(editor.frame()).toContain("entry 23");
    expect(editor.frame().split("\n")[y]).toContain("add(");
  });
});
