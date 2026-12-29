/** Unit tests for `tokenizeSource`, on the real highlighter. */
import { describe, expect, it } from "bun:test";
import { createHighlighter } from "ts-syntax-highlighter";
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
    expect(tokens.map((token) => token.content).join("")).toBe(lines[line - 1]!);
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
});
