import { afterEach, describe, expect, it } from "bun:test";
import { TextAttributes } from "@opentui/core";
import { mountEditor, type EditorHarness } from "./utils/editor-harness";

const CTRL_DOWN = "\x1b[57442;5u";
const CTRL_UP = "\x1b[57442;5:3u";
const LINE = "see [docs](https://a.b/c) now";
const tab = (name: string) => ({ path: `/${name}`, name, filetype: name.endsWith(".md") ? "markdown" : "text", content: `${LINE}\n\nplain` });

let editor: EditorHarness;
afterEach(() => editor.unmount());

async function open(name = "a.md") {
  editor = await mountEditor({ tabs: [tab(name)], activePath: `/${name}` });
  await Bun.sleep(300);
  const rows = editor.frame().split("\n");
  const y = rows.findIndex((row) => row.includes("https://"));
  return { x: rows[y]!.indexOf("https://"), y };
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
const ACTIVE = { text: "https://a.b/c", color: [0xff, 0x9e, 0x64], underlined: true };

describe("Links in the editor", () => {
  it("gives a URL its own color", async () => {
    await open();
    expect(urlLook()).toEqual(RESTING);
  });

  it("highlights the link when the pointer moves over it with Ctrl held", async () => {
    const { x, y } = await open();
    await editor.hover(x + 2, y);
    expect(urlLook()).toEqual(RESTING);
    await editor.hover(x + 3, y, { ctrl: true });
    expect(urlLook()).toEqual(ACTIVE);
    await editor.hover(x - 3, y, { ctrl: true });
    expect(urlLook()).toEqual(RESTING);
  });

  it("follows Ctrl while the pointer rests on the link", async () => {
    const { x, y } = await open();
    await editor.hover(x, y);
    await editor.sendKeys(CTRL_DOWN);
    expect(urlLook()).toEqual(ACTIVE);
    await editor.sendKeys(CTRL_UP);
    expect(urlLook()).toEqual(RESTING);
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
});
