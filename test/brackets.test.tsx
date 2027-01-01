import { afterEach, describe, expect, it } from "bun:test";
import { RGBA } from "@opentui/core";
import { createHighlighter } from "ts-syntax-highlighter";
import { findBrackets } from "../src/highlighting/find-brackets";
import { tokenizeSource } from "../src/highlighting/tokenize";
import { palette } from "../src/shared/theme";
import { mountEditor, type EditorHarness } from "./utils/editor-harness";

const HOVER = RGBA.fromHex(palette.surfaceHover);

describe("findBrackets", () => {
  /** The text from each opening bracket to its partner. */
  const pairs = async (source: string, language: string) => {
    const highlighter = await createHighlighter({ cache: false });
    return [...findBrackets(source, tokenizeSource(highlighter, source, language))]
      .filter(([from, to]) => from < to)
      .sort(([a], [b]) => a - b)
      .map(([from, to]) => source.slice(from, to + 1));
  };

  it("pairs nested brackets over several lines, in every kind of file", async () => {
    const source = "(a [b]\n{ (c)\n})";
    for (const language of ["text", "typescript", "python", "json", "css", "markdown"]) {
      expect(await pairs(source, language)).toEqual([source, "[b]", "{ (c)\n}", "(c)"]);
    }
  });

  it("keeps strings and comments apart from code", async () => {
    expect(await pairs('f("(", 1); // )\ng(/* ( */)', "typescript")).toEqual(['("(", 1)', "(/* ( */)"]);
    expect(await pairs("f(')') # (\ng()", "python")).toEqual(["(')')", "()"]);
    expect(await pairs('{ "a(": [")"] }', "json")).toEqual(['{ "a(": [")"] }', '[")"]']);
    expect(await pairs("echo \"(\" \")\"", "bash")).toEqual([]);
    expect(await pairs('f("a (b)") // c (d\n  // e)', "typescript")).toEqual(['("a (b)")', "(b)", "(d\n  // e)"]);
  });

  it("knows regular expressions and template literals", async () => {
    expect(await pairs("f(/[(]\"/, /\\/*/, a[0]); g(1)", "typescript")).toEqual(["(/[(]\"/, /\\/*/, a[0])", "[(]", "[0]", "(1)"]);
    expect(await pairs("`(${f(\")\", { a })}) ) ${`]`}`; [1]", "typescript")).toEqual([
      "(${f(\")\", { a })})", "{f(\")\", { a })}", "(\")\", { a })", "{ a }", "{`]`}", "[1]",
    ]);
  });

  it("pairs the braces of JSX, and brackets in markup and its scripts", async () => {
    expect(await pairs("<p a={f(1)}>(x {y})</p>", "tsx")).toEqual(["{f(1)}", "(1)", "(x {y})", "{y}"]);
    expect(await pairs("<p>(a)</p><script>f(')')</script>", "html")).toEqual(["(a)", "(')')"]);
  });

  it("recovers from a missing partner", async () => {
    expect(await pairs("{ f( }\n(a)) ]", "typescript")).toEqual(["{ f( }", "(a)"]);
    expect(await pairs("({ a) })", "text")).toEqual(["({ a) })", "{ a) }"]);
  });
});

describe("Brackets in the editor", () => {
  let editor: EditorHarness;
  afterEach(() => editor.unmount());

  const open = async (content: string, focused = false) => {
    editor = await mountEditor({
      focused,
      tabs: [
        { path: "/a.ts", name: "a.ts", filetype: "typescript", content },
        { path: "/b.txt", name: "b.txt", filetype: "text", content: "plain (text)" },
      ],
      activePath: "/a.ts",
    });
    await Bun.sleep(200);
    await editor.hover(0, 0);
  };
  const highlighted = () =>
    editor.spans().lines.flatMap(({ spans }, row) => spans.filter(({ bg }) => bg.equals(HOVER)).map(({ text }) => `${text} ${row}`));
  const rowOf = (text: string) => editor.frame().split("\n").findIndex((row) => row.includes(text));
  const columnOf = (text: string) => {
    const row = editor.frame().split("\n")[rowOf(text)];
    return Bun.stringWidth(row.slice(0, row.indexOf(text)));
  };

  it("highlights both brackets while the pointer is on one of them", async () => {
    await open("日(\n  [1]\n);\n)");
    const [first, inner, last] = [rowOf("日("), rowOf("[1]"), rowOf(");")];
    expect(highlighted()).toEqual([]);
    await editor.hover(columnOf("日(") + 2, first);
    expect(highlighted()).toEqual([`( ${first}`, `) ${last}`]);
    await editor.hover(columnOf(");"), last);
    expect(highlighted()).toEqual([`( ${first}`, `) ${last}`]);
    await editor.hover(columnOf("[1]"), inner);
    expect(highlighted()).toEqual([`[ ${inner}`, `] ${inner}`]);
    await editor.hover(columnOf("1]"), inner);
    expect(highlighted()).toEqual([]);
    // Nothing belongs to the last one.
    await editor.hover(columnOf(");"), last + 1);
    expect(highlighted()).toEqual([]);
  });

  it("highlights one pair at the caret, also right after an edit", async () => {
    await open("f(g(x))", true);
    const row = rowOf("f(g");
    await editor.click(columnOf("x))"), row);
    await editor.hover(0, 0);
    // Behind `g(`, and then between the two closing brackets.
    expect(highlighted()).toEqual([`( ${row}`, `) ${row}`]);
    const frameBefore = editor.spans().lines[row].spans.map(({ text }) => text);
    expect(frameBefore).toContain("(");
    await editor.sendKeys("\x1b[C");
    expect(highlighted()).toHaveLength(2);
    await editor.sendKeys("y");
    expect(editor.frame()).toContain("f(g(xy))");
    expect(highlighted()).toEqual([`( ${row}`, `) ${row}`]);
    await Bun.sleep(200);
    await editor.hover(0, 0);
    expect(highlighted()).toEqual([`( ${row}`, `) ${row}`]);
    await editor.setProps({ focused: false });
    expect(highlighted()).toEqual([]);
  });

  it("follows the active tab", async () => {
    await open("f(x)", true);
    await editor.click(columnOf("(x"), rowOf("f(x"));
    await editor.hover(0, 0);
    expect(highlighted()).toHaveLength(2);
    await editor.setProps({ activePath: "/b.txt" });
    expect(highlighted()).toEqual([]);
    await Bun.sleep(200);
    await editor.hover(columnOf("(text"), rowOf("plain"));
    expect(highlighted()).toHaveLength(2);
  });
});
