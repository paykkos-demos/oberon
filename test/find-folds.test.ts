import { describe, expect, it } from "bun:test";
import { createHighlighter } from "ts-syntax-highlighter";
import { findBrackets } from "../src/highlighting/find-brackets";
import { findFolds } from "../src/highlighting/find-folds";
import { tokenizeSource } from "../src/highlighting/tokenize";

describe("findFolds", () => {
  /** The first and last line of each block, counted from 1 like in the editor. */
  const folds = async (language: string, ...lines: string[]) => {
    const source = lines.join("\n");
    const tokens = tokenizeSource(await createHighlighter({ cache: false }), source, language);
    return findFolds(source, tokens, findBrackets(source, tokens), language).map(({ start, end }) => [start + 1, end + 1]);
  };

  it("leaves the line with the closing bracket visible", async () => {
    expect(await folds("typescript", "if (a) {", "  b();", "} else {", "  c([", "    1,", "  ]);", "}")).toEqual([[1, 2], [3, 6], [4, 5]]);
    expect(await folds("css", ".a {", "  b: c;", "}")).toEqual([[1, 2]]);
    expect(await folds("json", "{", '  "a": [', "    1", "  ]", "}")).toEqual([[1, 4], [2, 3]]);
    expect(await folds("java", "void f()", "{", "  a();", "}")).toEqual([[2, 3]]);
  });

  it("hides the last line if it does not start with the bracket", async () => {
    expect(await folds("text", "(def (a)", "(b))", "c")).toEqual([[1, 2]]);
    expect(await folds("typescript", "f(a,", "b) + g(1)")).toEqual([]);
  });

  it("finds indented blocks, without the empty lines after them", async () => {
    expect(await folds("python", "class A:", "    def f(self):", "        a", "", "        b", "", "", "c")).toEqual([[1, 5], [2, 5]]);
    expect(await folds("yaml", "a:", "  b:", "    - c", "  d: 1", "e: 2")).toEqual([[1, 4], [2, 3]]);
    expect(await folds("bash", "if a; then", "\tb", "fi")).toEqual([[1, 2]]);
  });

  it("finds elements in markup and JSX", async () => {
    expect(await folds("html", "<ul>", "<li>a", "</ul>", "<p>b</p>")).toEqual([[1, 2]]);
    expect(await folds("tsx", "<a", '  b="c"', ">", "  d", "</a>")).toEqual([[1, 4]]);
  });

  it("finds comments, but no blocks inside of them", async () => {
    expect(await folds("typescript", "/**", " * {", " *   a", " */", "f();", "// b {", "// }", "g(); // c")).toEqual([[1, 4], [6, 7]]);
    expect(await folds("python", "# a", "# b", "c")).toEqual([[1, 2]]);
  });

  it("finds sections and code blocks in Markdown", async () => {
    expect(await folds("markdown", "# A", "", "## B", "b", "", "## C", "```sh", "# no heading", "```", "# D")).toEqual([
      [1, 9], [3, 4], [6, 9], [7, 9],
    ]);
  });

  it("finds the blocks of component files", async () => {
    expect(await folds("svelte", "{#if a}", "  b", "{:else}", "  c", "{/if}")).toEqual([[1, 2], [3, 4]]);
    expect(await folds("astro", "---", "f({", "  a", "})", "---", "<A>", "b", "</A>")).toEqual([[2, 3], [6, 7]]);
    expect(await folds("mdx", "# A", "<B>", "c", "</B>", "# D")).toEqual([[1, 4], [2, 3]]);
  });

  it("finds nothing in flat or empty text", async () => {
    expect(await folds("text", "a", "b", "")).toEqual([]);
    expect(await folds("typescript", "")).toEqual([]);
  });
});
