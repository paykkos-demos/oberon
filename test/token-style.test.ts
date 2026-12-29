/** Unit tests for the token → style mapping, on the real tokenizer's output. */
import { describe, expect, it } from "bun:test";
import { createHighlighter } from "ts-syntax-highlighter";
import { syntaxStyles } from "../src/highlighting/syntax-styles";
import { tokenStyleName } from "../src/highlighting/token-style";

/** Every token of a source, as text → style name. */
async function stylesOf(source: string, language: string): Promise<Record<string, string>> {
  const highlighter = await createHighlighter({ cache: false });
  const { tokens } = highlighter.highlightSync(source, language);
  return Object.fromEntries(
    tokens.flatMap((line) => line.tokens.map((token) => [token.content, tokenStyleName(token)])),
  );
}

describe("tokenStyleName", () => {
  it("styles Markdown by scope", async () => {
    const styles = await stylesOf(
      [
        "# Title",
        "plain **bold** and *italic* and ~~gone~~ and `code` and [link](http://a.b)",
        "- bullet",
        "1. number",
        "> quote",
        "```ts",
        "const a = 1;",
        "```",
      ].join("\n"),
      "markdown",
    );

    expect(styles).toMatchObject({
      "# Title": "markup.heading",
      "plain ": "default",
      "**bold**": "markup.strong",
      "*italic*": "markup.italic",
      "~~gone~~": "markup.strikethrough",
      "`code`": "markup.raw",
      "[link](http://a.b)": "markup.link",
      "- ": "markup.list",
      "1. ": "markup.list",
      "> quote": "markup.quote",
      "const a = 1;": "markup.raw",
    });
    // Every style it names is in the table.
    for (const name of Object.values(styles)) expect(syntaxStyles).toHaveProperty([name]);
  });

  it("still styles code by type", async () => {
    const styles = await stylesOf('const a = "s"; // note', "typescript");
    expect(styles["const"]).toBe("keyword");
    expect(styles["// note"]).toBe("comment");
  });
});
