/** Unit tests for `tokenizeSource`, on the real highlighter. */
import { describe, expect, it } from "bun:test";
import { createHighlighter } from "ts-syntax-highlighter";
import { languageOfFile } from "../src/highlighting/languages";
import { tokenizeSource } from "../src/highlighting/tokenize";
import { tokenStyleName } from "../src/highlighting/token-style";

/** Each line's tokens as [style, text], after checking they cover the line exactly. */
async function styled(source: string, language = "markdown"): Promise<Array<Array<[string, string]>>> {
  const highlighter = await createHighlighter({ cache: false });
  const lines = source.split("\n");
  const result = tokenizeSource(highlighter, source, language);
  expect(result.length).toBe(lines.length);
  return result.map(({ line, tokens }) => {
    let column = 0;
    for (const token of tokens) {
      expect(token.offset).toBe(column);
      column += token.content.length;
    }
    expect(tokens.map((token) => token.content).join("")).toBe(lines[line - 1]);
    return tokens.map((token) => [tokenStyleName(token), token.content]);
  });
}

describe("tokenizeSource", () => {
  it("colors a fenced block in its own language", async () => {
    const lines = await styled("```ts\nconst a = 1;\n\n// note\n```\nafter **bold**");
    expect(lines[0]).toEqual([["markup.raw", "```ts"]]);
    expect(lines[1]).toContainEqual(["keyword", "const"]);
    expect(lines[2]).toEqual([]);
    expect(lines[3]).toEqual([["comment", "// note"]]);
    expect(lines[4]).toEqual([["markup.raw", "```"]]);
    expect(lines[5]).toContainEqual(["markup.strong", "**bold**"]);
  });

  it("keeps a block without a known language in one color", async () => {
    for (const fence of ["```", "```mermaid", "~~~"]) {
      const lines = await styled(`${fence}\ngraph **x**\n${fence.slice(0, 3)}`);
      expect(lines[1]).toEqual([["markup.raw", "graph **x**"]]);
    }
  });

  it("colors a block that is still being typed", async () => {
    const lines = await styled("```py\n# note\nx = None");
    expect(lines[1]).toEqual([["comment", "# note"]]);
    expect(lines[2]).toContainEqual(["constant", "None"]);
  });

  it("follows bold text and code across a wrapped line", async () => {
    expect(await styled("- a **bold\n  wraps** then `co\nde`")).toEqual([
      [["markup.list", "- "], ["default", "a "], ["markup.strong", "**bold"]],
      [["markup.strong", "  wraps**"], ["default", " then "], ["markup.raw", "`co"]],
      [["markup.raw", "de`"]],
    ]);
  });

  it("does not join separate blocks", async () => {
    const lines = await styled("a **b\n- c** d\n\ne **f\n\ng** h");
    expect(lines.flat().map(([style]) => style)).not.toContain("markup.strong");
  });

  it("formats the text inside table cells", async () => {
    const lines = await styled("| `a` | **b** |\n|---|---|\n| - | x |");
    expect(lines[0]).toContainEqual(["markup.raw", "`a`"]);
    expect(lines[0]).toContainEqual(["markup.strong", "**b**"]);
    expect(lines[2]).toEqual([["default", "| - | x |"]]);
  });

  it("leaves other languages to the highlighter", async () => {
    const lines = await styled("const a = 1;", "typescript");
    expect(lines[0]).toContainEqual(["keyword", "const"]);
  });

  it("colors the code inside a template literal", async () => {
    const [line] = await styled("const a = `hi ${name.trim()} \\${no} \\` ${1}`;", "typescript");
    expect(line.slice(6)).toEqual([
      ["string", "`hi "], ["operator", "${"], ["default", "name"], ["operator", "."], ["function", "trim"],
      ["punctuation", "("], ["punctuation", ")"], ["operator", "}"], ["string", " \\${no} \\` "],
      ["operator", "${"], ["number", "1"], ["operator", "}"], ["string", "`"], ["punctuation", ";"],
    ]);
  });

  it("follows nested templates, braces and line breaks", async () => {
    const lines = await styled("f(`a\n b ${g({ x: `in ${deep} }` })} c\n\n${\n  1 // }\n} end`); const z = 1;", "javascript");
    expect(lines[0]).toContainEqual(["string", "`a"]);
    expect(lines[1][0]).toEqual(["string", " b "]);
    expect(lines[1]).toContainEqual(["function", "g"]);
    expect(lines[1]).toContainEqual(["string", "`in "]);
    expect(lines[1]).toContainEqual(["default", "deep"]);
    expect(lines[1]).toContainEqual(["string", " }`"]);
    expect(lines[1].at(-1)).toEqual(["string", " c"]);
    expect(lines[2]).toEqual([]);
    expect(lines[4]).toContainEqual(["comment", "// }"]);
    expect(lines[5].slice(0, 2)).toEqual([["operator", "}"], ["string", " end`"]]);
    expect(lines[5]).toContainEqual(["keyword", "const"]);
  });

  it("starts no template at a backtick in a string, comment or regular expression", async () => {
    for (const code of ["'`'", '"`"', "/`/g", "/[/`]/", "1 // `", "1 /* ` */"]) {
      const lines = await styled(`let a = ${code}\nconst b = 1;`, "typescript");
      expect(lines[1]).toContainEqual(["keyword", "const"]);
    }
  });

  it("finds a template after a division, an apostrophe or an address in JSX", async () => {
    for (const code of ["a / b / `x`", "<p>don't {`x`}</p>", "<p>http://a.b {`x`}</p>", "<br /> + `x`"]) {
      const lines = await styled(`${code}\nconst b = 1;`, "typescript");
      expect(lines[0]).toContainEqual(["string", "`x`"]);
      expect(lines[1]).toContainEqual(["keyword", "const"]);
    }
  });

  it("keeps an apostrophe in JSX text on its own line", async () => {
    const lines = await styled("<p>don't</p>\nconst b = 1;", "typescript");
    expect(lines[1]).toContainEqual(["keyword", "const"]);
  });

  it("colors a template that is still being typed, and one in Markdown", async () => {
    expect((await styled("a = `x ${b", "typescript"))[0].at(-1)).toEqual(["default", "b"]);
    expect((await styled("a = `x", "typescript"))[0].at(-1)).toEqual(["string", "`x"]);
    expect((await styled("```ts\n`x ${b}`\n```"))[1]).toContainEqual(["operator", "${"]);
  });

  it("colors JSX tags, and leaves their text plain", async () => {
    const lines = await styled('a = <div id="x" on={() => 1}>\nit\'s for you &amp; {`t`}\n</div>;\nconst b = 1;', "tsx");
    expect(lines[0].slice(-18)).toEqual([
      ["punctuation", "<"], ["tag", "div"], ["default", " "], ["attribute", "id"], ["operator", "="], ["string", '"x"'],
      ["default", " "], ["attribute", "on"], ["operator", "="], ["operator", "{"], ["punctuation", "("], ["punctuation", ")"],
      ["default", " "], ["operator", "=>"], ["default", " "], ["number", "1"], ["operator", "}"], ["punctuation", ">"],
    ]);
    expect(lines[1]).toEqual([
      ["default", "it's for you "], ["constant", "&amp;"], ["default", " "], ["operator", "{"], ["string", "`t`"], ["operator", "}"],
    ]);
    expect(lines[2].slice(0, 3)).toEqual([["punctuation", "</"], ["tag", "div"], ["punctuation", ">"]]);
    expect(lines[3]).toContainEqual(["keyword", "const"]);
    expect((await styled("<Foo.Bar/>", "jsx"))[0][1]).toEqual(["type", "Foo.Bar"]);
  });

  it("colors HTML on every line, with the scripts and styles inside", async () => {
    const lines = await styled("<!-- a\n<b> -->\n<p class=x hidden>if 5\n<script>\nconst a = '</p>';\n</script><style>\na { b: 1px }</style>\n<p>", "html");
    expect(lines[1]).toEqual([["comment", "<b> -->"]]);
    expect(lines[2]).toEqual([
      ["punctuation", "<"], ["tag", "p"], ["default", " "], ["attribute", "class"], ["operator", "="], ["string", "x"],
      ["default", " "], ["attribute", "hidden"], ["punctuation", ">"], ["default", "if 5"],
    ]);
    expect(lines[4]).toContainEqual(["keyword", "const"]);
    expect(lines[4]).toContainEqual(["string", "'</p>'"]);
    expect(lines[6]).toContainEqual(["number", "1"]);
    expect(lines[7]).toContainEqual(["tag", "p"]);
  });

  it("colors XML, and a value with several lines", async () => {
    const lines = await styled('<?xml version="1.0"?>\n<a:b c="1\n2">3</a:b><![CDATA[<d>]]>', "xml");
    expect(lines[0].slice(0, 2)).toEqual([["punctuation", "<?"], ["keyword", "xml"]]);
    expect(lines[2]).toEqual([
      ["string", '2"'], ["punctuation", ">"], ["default", "3"], ["punctuation", "</"], ["tag", "a:b"], ["punctuation", ">"],
      ["string", "<![CDATA[<d>]]>"],
    ]);
  });

  it("knows the languages with tags by their file name, and in Markdown", async () => {
    expect(["a.tsx", "A.JSX", "a.svg", "a.xhtml", "a.ts", "a.vue", "a.zzz"].map(languageOfFile)).toEqual([
      "tsx", "jsx", "xml", "html", "typescript", "vue", "text",
    ]);
    expect((await styled("```tsx\na = <b>for</b>\n```"))[1]).toContainEqual(["default", "for"]);
  });
});
