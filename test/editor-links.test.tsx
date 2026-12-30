import { afterEach, describe, expect, it } from "bun:test";
import { TextAttributes } from "@opentui/core";
import { mountEditor, type EditorHarness } from "./utils/editor-harness";

const CTRL_DOWN = "\x1b[57442;5u";
const CTRL_UP = "\x1b[57442;5:3u";
const LINE = "see [docs](https://a.b/c) now";
const tab = (name: string, content: string) => ({ path: `/${name}`, name, filetype: name.endsWith(".md") ? "markdown" : "text", content });

let editor: EditorHarness;
afterEach(() => editor.unmount());

async function open(name = "a.md", content = `${LINE}\n\nplain`) {
  editor = await mountEditor({ tabs: [tab(name, content)], activePath: `/${name}` });
  await Bun.sleep(300);
  const rows = editor.frame().split("\n");
  const y = rows.findIndex((row) => row.includes("https://"));
  return { x: rows[y].indexOf("https://"), y };
}

function urlLook() {
  const span = editor.spans().lines.flatMap((line) => line.spans).find((each) => each.text.includes("https://a.b/c"))!;
  return {
    text: span.text,
    color: span.fg.toInts().slice(0, 3),
    underlined: (span.attributes & TextAttributes.UNDERLINE) !== 0,
  };
}

const RESTING = { text: "https://a.b/c", color: [0x73, 0xda, 0xca], underlined: false };
const HOVERED = { text: "https://a.b/c", color: [0xff, 0x9e, 0x64], underlined: false };
const ACTIVE = { text: "https://a.b/c", color: [0xff, 0x9e, 0x64], underlined: true };

describe("Links in the editor", () => {
  it("gives a URL its own color", async () => {
    await open();
    expect(urlLook()).toEqual(RESTING);
  });

  it("colors the link under the pointer, and underlines it with Ctrl held", async () => {
    const { x, y } = await open();
    await editor.hover(x + 2, y);
    expect(urlLook()).toEqual(HOVERED);
    await editor.hover(x + 3, y, { ctrl: true });
    expect(urlLook()).toEqual(ACTIVE);
    await editor.hover(x + 2, y);
    expect(urlLook()).toEqual(HOVERED);
    await editor.hover(x - 3, y, { ctrl: true });
    expect(urlLook()).toEqual(RESTING);
  });

  it("follows Ctrl while the pointer rests on the link", async () => {
    const { x, y } = await open();
    await editor.hover(x, y);
    await editor.sendKeys(CTRL_DOWN);
    expect(urlLook()).toEqual(ACTIVE);
    await editor.sendKeys(CTRL_UP);
    expect(urlLook()).toEqual(HOVERED);
  });

  it("opens the link on Ctrl+click only", async () => {
    const { x, y } = await open();
    await editor.click(x + 1, y);
    expect(editor.calls().onOpenLink).toEqual([]);
    await editor.click(x + 1, y, { ctrl: true });
    expect(editor.calls().onOpenLink).toEqual(["https://a.b/c"]);
    await editor.click(x - 3, y, { ctrl: true });
    expect(editor.calls().onOpenLink).toHaveLength(1);
  });

  it("does not select text or move the caret when opening a link", async () => {
    const { x, y } = await open();
    await editor.click(x - 11, y + 2);
    await editor.hover(x + 4, y, { ctrl: true });
    await editor.click(x + 4, y, { ctrl: true });
    await editor.hover(x - 5, y + 2);
    await editor.type("X");
    expect(editor.calls().onContent.at(-1)).toBe(`${LINE}\n\nXplain`);
  });

  it("types normally while the pointer rests on a link", async () => {
    const { x, y } = await open();
    await editor.hover(x, y);
    await editor.sendKeys("\x1b[57441;2u\x1b[97:65;2;65u\x1b[97;1:3u");
    expect(editor.calls().onContent.at(-1)).toBe(`A${LINE}\n\nplain`);
  });

  it("leaves other file types alone", async () => {
    const { x, y } = await open("a.txt");
    await editor.click(x, y, { ctrl: true });
    expect(editor.calls().onOpenLink).toEqual([]);
  });

  it("does not open a link when the pointer was dragged", async () => {
    const { x, y } = await open();
    const ctrl = { ctrl: true };
    await editor.press(x, y, ctrl);
    await editor.dragTo(x + 4, y, ctrl);
    expect(urlLook()).toEqual(RESTING);
    await editor.release(x + 4, y, ctrl);
    expect(editor.calls().onOpenLink).toEqual([]);
    await editor.click(x + 4, y, ctrl);
    expect(editor.calls().onOpenLink).toHaveLength(1);
  });

  it("drops the highlight when the terminal loses focus or a key is pressed", async () => {
    const { x, y } = await open();
    await editor.hover(x, y, { ctrl: true });
    await editor.sendKeys("\x1b[O");
    expect(urlLook()).toEqual(RESTING);
    await editor.hover(x + 1, y, { ctrl: true });
    expect(urlLook()).toEqual(ACTIVE);
    await editor.sendKeys("\x1b[B");
    expect(urlLook()).toEqual(RESTING);
  });

  it("colors a link while it is being typed", async () => {
    editor = await mountEditor({ tabs: [tab("a.md", "x\nhttps:/")], activePath: "/a.md" });
    await editor.sendKeys("\x1b[B\x1b[F");
    await editor.type("/a.b/c");
    await Bun.sleep(200);
    expect(urlLook()).toEqual(RESTING);
  });

  it("finds a link behind wide characters, and exactly up to its end", async () => {
    await open("a.md", "日本 https://a.b/c end");
    const y = editor.frame().split("\n").findIndex((row) => row.includes("https://"));
    const row = editor.frame().split("\n")[y];
    const x = Bun.stringWidth(row.slice(0, row.indexOf("https://")));
    await editor.click(x - 1, y, { ctrl: true });
    await editor.click(x + 13, y, { ctrl: true });
    expect(editor.calls().onOpenLink).toEqual([]);
    await editor.click(x, y, { ctrl: true });
    await editor.click(x + 12, y, { ctrl: true });
    expect(editor.calls().onOpenLink).toEqual(["https://a.b/c", "https://a.b/c"]);
  });

  it("finds a link after scrolling in both directions", async () => {
    const lines = Array.from({ length: 60 }, (_, i) => `${"-".repeat(90)} https://a.b/${i} ${"-".repeat(60)}`);
    editor = await mountEditor({
      tabs: [tab("a.md", lines.join("\n"))],
      activePath: "/a.md",
      scrollOffsets: { "/a.md": { x: 60, y: 20 } },
    });
    const rows = editor.frame().split("\n");
    const y = 10;
    const url = /https:\S+/.exec(rows[y])!;
    await editor.click(url.index + 2, y, { ctrl: true });
    expect(editor.calls().onOpenLink).toEqual([url[0]]);
    expect(Number(url[0].split("/").at(-1))).toBeGreaterThanOrEqual(20);
  });
});
