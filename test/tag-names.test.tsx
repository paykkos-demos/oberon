import { afterEach, describe, expect, it } from "bun:test";
import { RGBA, TextAttributes } from "@opentui/core";
import { findTags } from "../src/highlighting/find-tags";
import { palette } from "../src/shared/theme";
import { mountEditor, type EditorHarness } from "./utils/editor-harness";

const HOVER = RGBA.fromHex(palette.surfaceHover);
const SOURCE = "const 日 = (\n  <Box>\n    <b>x</b><b>日</b><i/>\n  </Box>\n);";

describe("findTags", () => {
  /** Each tag as `name:line`, with the line of its partner. */
  const pairs = (source: string, language: string) => {
    const lineOf = (offset: number) => source.slice(0, offset).split("\n").length;
    return findTags(source, language).map(({ name, start, partner }) => `${name} ${lineOf(start)}-${partner ? lineOf(partner.start) : "x"}`);
  };

  it("pairs nested elements with the same name", () => {
    const source = "<a>\n<a>\n</a>\n</a>";
    for (const language of ["jsx", "tsx", "html", "xml", "vue", "svelte", "astro", "mdx"]) {
      expect(pairs(source, language)).toEqual(["a 1-4", "a 2-3", "a 3-2", "a 4-1"]);
    }
  });

  it("knows elements without a closing tag", () => {
    expect(pairs("<ul>\n<li><br>\n<LI>\n</li></ul>", "html")).toEqual(["ul 1-4", "li 2-x", "br 2-x", "LI 3-4", "li 4-3", "ul 4-1"]);
    expect(pairs("<a><b/>\n</a>", "xml")).toEqual(["a 1-2", "b 1-x", "a 2-1"]);
  });

  it("finds no tags in scripts, comments, strings, comparisons or type parameters", () => {
    expect(pairs("<script>a('<b>')</script><!-- <i> -->", "html")).toEqual(["script 1-1", "script 1-1"]);
    const code = [
      "a < b && c > d;", "f<T>(x);", "const g = <T,>(x: T) => x;", "const h = <T extends X>(x: T) => x;",
      "type F = <T>(x: T) => T;", "'<b>'; `<i>`; // <u>", "/* <p> */",
    ];
    expect(pairs(code.join("\n"), "tsx")).toEqual([]);
    expect(pairs("const a = <T>(x: T) => x;", "typescript")).toEqual([]);
  });

  it("follows JSX through expressions, attributes and type arguments", () => {
    const source = "f(<A<string> b={c > 1 && <B>{`${<C/>}`}</B>}>\n{/* <D> */ x ? <E.F>(</E.F> : <></>}\n</A>)";
    expect(pairs(source, "tsx")).toEqual(["A 1-3", "B 1-1", "C 1-x", "B 1-1", "E.F 2-2", "E.F 2-2", "A 3-1"]);
  });

  it("finds the tags around and inside the code of components", () => {
    expect(pairs("{#if a < b}\n<A b={'<i>'}>\n{c}</A>{/if}\n<script>let a = '<p>';</script>", "svelte")).toEqual([
      "A 2-3", "A 3-2", "script 4-4", "script 4-4",
    ]);
    expect(pairs("---\nconst a = '<p>';\n---\n<!-- <i> --><ul>\n{b.map((c) => <A>\n<br></A>)}\n</ul></b>", "astro")).toEqual([
      "ul 4-7", "A 5-6", "br 6-x", "A 6-5", "ul 7-4", "b 7-x",
    ]);
    expect(pairs("# <A>\n`<b>` \\<c> a < d\n\n```\n<e>\n```\n{<f>\n</f>}</A>", "mdx")).toEqual(["A 1-8", "f 7-8", "f 8-7", "A 8-1"]);
  });

  it("recovers from a tag that is still being typed", () => {
    expect(pairs("<a>\n<b\n<c></c>\n</a>\n", "tsx")).toEqual(["a 1-4", "b 2-x", "c 3-3", "c 3-3", "a 4-1"]);
    expect(pairs("<a>\n</\n</a>; <b></b>", "tsx").at(-1)).toBe("b 3-3");
  });
});

describe("Tag names in the editor", () => {
  let editor: EditorHarness;
  afterEach(() => editor.unmount());

  const open = async (focused = false) => {
    editor = await mountEditor({
      focused,
      tabs: [
        { path: "/a.tsx", name: "a.tsx", filetype: "tsx", content: SOURCE },
        { path: "/c.astro", name: "c.astro", filetype: "astro", content: "---\n---\n<Box>\n  {a && <b>x</b>}\n</Box>" },
        { path: "/b.txt", name: "b.txt", filetype: "text", content: "<b>plain</b>" },
      ],
      activePath: "/a.tsx",
    });
    await Bun.sleep(200);
    await editor.hover(0, 0);
  };
  /** The highlighted names, each with its row on screen. */
  const highlighted = () =>
    editor.spans().lines.flatMap(({ spans }, row) => spans.filter(({ bg }) => bg.equals(HOVER)).map(({ text }) => `${text} ${row}`));
  const rowOf = (text: string) => editor.frame().split("\n").findIndex((row) => row.includes(text));
  /** The column on screen, also after wide characters. */
  const columnOf = (text: string, part: string) => {
    const row = editor.frame().split("\n")[rowOf(text)];
    return Bun.stringWidth(row.slice(0, row.indexOf(part, row.indexOf(text))));
  };

  it("highlights both names while the pointer is on one of them", async () => {
    await open();
    const [first, inner, last] = [rowOf("<Box>"), rowOf("<b>x"), rowOf("</Box>")];
    expect(highlighted()).toEqual([]);
    await editor.hover(columnOf("<Box>", "Box") + 2, first);
    expect(highlighted()).toEqual([`Box ${first}`, `Box ${last}`]);
    await editor.hover(columnOf("</Box>", "Box"), last);
    expect(highlighted()).toEqual([`Box ${first}`, `Box ${last}`]);
    await editor.hover(columnOf("</Box>", "/"), last);
    expect(highlighted()).toEqual([]);
    // The closing tag is behind a wide character.
    await editor.hover(columnOf("<b>日", "b"), inner);
    expect(highlighted()).toEqual([`b ${inner}`, `b ${inner}`]);
    await editor.hover(columnOf("<i/>", "i"), inner);
    expect(highlighted()).toEqual([`i ${inner}`]);
    await editor.hover(0, 0);
    expect(highlighted()).toEqual([]);
  });

  it("highlights both names in Astro, also inside of its code", async () => {
    await open();
    await editor.setProps({ activePath: "/c.astro" });
    await Bun.sleep(200);
    await editor.hover(columnOf("<Box>", "Box"), rowOf("<Box>"));
    expect(highlighted()).toEqual([`Box ${rowOf("<Box>")}`, `Box ${rowOf("</Box>")}`]);
    await editor.hover(columnOf("<b>x", "b"), rowOf("<b>x"));
    expect(highlighted()).toEqual([`b ${rowOf("<b>x")}`, `b ${rowOf("<b>x")}`]);
  });

  it("highlights both names while the caret is on one of them, and after edits", async () => {
    await open(true);
    const [first, last] = [rowOf("<Box>"), rowOf("</Box>")];
    await editor.click(columnOf("<Box>", "Box") + 1, first);
    await editor.hover(0, 0);
    expect(highlighted()).toEqual([`Box ${first}`, `Box ${last}`]);
    // Still there after the colors were painted again.
    await editor.sendKeys("y");
    expect(highlighted()).toEqual([`Byox ${first}`]);
    await editor.sendKeys("\x7f");
    await Bun.sleep(250);
    await editor.hover(0, 0);
    expect(highlighted()).toEqual([`Box ${first}`, `Box ${last}`]);
    // At the end of the name, and behind the bracket.
    await editor.sendKeys("\x1b[C\x1b[C");
    expect(highlighted()).toHaveLength(2);
    await editor.sendKeys("\x1b[C");
    expect(highlighted()).toEqual([]);
  });

  it("shows no caret highlight without focus or in another tab", async () => {
    await open(true);
    await editor.click(columnOf("<Box>", "Box"), rowOf("<Box>"));
    await editor.hover(0, 0);
    expect(highlighted()).toHaveLength(2);
    await editor.setProps({ focused: false });
    expect(highlighted()).toEqual([]);
    await editor.setProps({ focused: true });
    expect(highlighted()).toHaveLength(2);
    await editor.setProps({ activePath: "/b.txt" });
    expect(highlighted()).toEqual([]);
    await editor.setProps({ activePath: "/a.tsx", carets: { "/a.tsx": { row: 1, col: 3 } } });
    expect(highlighted()).toHaveLength(2);
  });

  it("shows both names in the same way, with and without Ctrl", async () => {
    const content = "<A.Box>\n  日 <i/>\n</A.Box>";
    const origin = { start: { line: 0, character: 3 }, end: { line: 0, character: 6 } };
    await open();
    await editor.setProps({
      tabs: [{ path: "/d.tsx", name: "d.tsx", filetype: "tsx", content }],
      activePath: "/d.tsx",
      findDefinition: () => Promise.resolve({ origin, path: "/c.ts", position: origin.start }),
    });
    const [first, last] = [rowOf("<A.Box>"), rowOf("</A.Box>")];
    const orange = (isUnderlined: boolean) =>
      editor.spans().lines.flatMap(({ spans }, row) =>
        spans
          .filter(({ fg, bg, attributes }) =>
            fg.equals(RGBA.fromHex(palette.highlight)) && bg.equals(HOVER) && ((attributes & TextAttributes.UNDERLINE) !== 0) === isUnderlined)
          .map(({ text }) => `${text} ${row}`));
    const x = columnOf("<A.Box>", "Box");
    await editor.hover(x, first);
    expect(orange(false)).toEqual([`A.Box ${first}`, `A.Box ${last}`]);
    // Only the part with the definition is underlined, in both tags.
    await editor.hover(x + 1, first, { ctrl: true });
    expect(orange(true)).toEqual([`Box ${first}`, `Box ${last}`]);
    expect(orange(false)).toEqual([`A. ${first}`, `A. ${last}`]);
    await editor.hover(x, first);
    expect(orange(true)).toEqual([]);
  });
});
