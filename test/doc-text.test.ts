import { beforeAll, describe, expect, it } from "bun:test";
import { chunkOf, loadHighlighter } from "../src/highlighting/colored-text";
import { docChunks } from "../src/highlighting/doc-text";
import { wrapChunks } from "../src/shared/wrap-chunks";

const plain = (markdown: string) => docChunks(markdown).map(({ text }) => text).join("");
const wrap = (text: string, width: number) =>
  wrapChunks([chunkOf(text, "default")], width).map((row) => row.map((chunk) => chunk.text).join(""));

describe("docChunks", () => {
  beforeAll(loadHighlighter);

  it("leaves out the signs of Markdown", () => {
    expect(plain("The **`path`** of `a_b * c * d`, *not* [this `one`](https://example.com/a).")).toBe("The path of a_b * c * d, not this one.");
  });

  it("joins the lines of a paragraph, but not lists and tags", () => {
    expect(plain("One\ntwo.\n- a\n- b\n\n\n\n*@param* `a` — First\n  line\n\n*@returns* — it")).toBe(
      "One two.\n- a\n- b\n\n@param a — First line\n@returns — it",
    );
  });

  it("shows code as it is", () => {
    expect(plain("*@example*\n```tsx\nconst a = `b`;\n\n  add(1, **2**)\n```\n\n\n*@deprecated* — no")).toBe(
      "@example\nconst a = `b`;\n\n  add(1, **2**)\n\n@deprecated — no",
    );
  });
});

describe("wrapChunks", () => {
  it("wraps between words, and inside of long ones", () => {
    expect(wrap("one two three", 7)).toEqual(["one two", "three"]);
    expect(wrap("abcdefgh ij", 3)).toEqual(["abc", "def", "gh", "ij"]);
    expect(wrap("a\n\n  b", 5)).toEqual(["a", "", "  b"]);
    expect(wrap("日本語", 4)).toEqual(["日本", "語"]);
  });

  it("keeps the colors", () => {
    const rows = wrapChunks([chunkOf("ab cd", "string"), chunkOf("ef", "keyword")], 4);
    expect(rows.map((row) => row.map(({ text }) => text))).toEqual([["ab"], ["cd", "ef"]]);
    expect(rows[1][1].fg).toEqual(chunkOf("x", "keyword").fg);
  });
});
