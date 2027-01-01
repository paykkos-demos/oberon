/** The list of suggestions in the code editor panel. */
import { afterEach, describe, expect, it } from "bun:test";
import type { FindSuggestions, Suggestion, TextEdit } from "../src/language/suggestion";
import { mountEditor, type EditorHarness } from "./utils/editor-harness";

const TAB = "\t";
const ENTER = "\r";
const ESCAPE = "\x1b[27u";
const DOWN = "\x1b[B";
const UP = "\x1b[A";
const CTRL_SPACE = "\x1b[32;5u";

describe("Suggestions in the editor", () => {
  let editor: EditorHarness | undefined;
  let questions: Array<{ caret: number; trigger?: string; isManual: boolean }> = [];
  afterEach(async () => {
    await editor?.unmount();
    editor = undefined;
  });

  const answerWith = (names: string[], more: Partial<Suggestion> = {}, imports: TextEdit[] = []): FindSuggestions =>
    (_path, caret, reason) => {
      questions.push({ caret, ...reason });
      const text = editor?.calls().onContent.at(-1) ?? "";
      const from = caret - (/\w*$/.exec(text.slice(0, caret))?.[0].length ?? 0);
      const items = names.map((name) => ({
        label: name, kind: "function", insertText: name, from, filterText: name, sortText: "11", ...more,
      }));
      return Promise.resolve({ from, items, isIncomplete: false, findImports: () => Promise.resolve(imports) });
    };
  const mount = async (content: string, findSuggestions: FindSuggestions, size: { width?: number; height?: number } = {}) => {
    questions = [];
    const tab = { path: "/a.ts", name: "a.ts", filetype: "typescript", content };
    editor = await mountEditor({ tabs: [tab], activePath: "/a.ts", findSuggestions, ...size });
    return editor;
  };
  const text = () => editor?.calls().onContent.at(-1);
  const isOpen = () => editor?.frame().includes("function") ?? false;

  it("opens while typing, narrows down without asking again, and closes without a match", async () => {
    const e = await mount("", answerWith(["alpha", "alpine", "beta"]));
    await e.type("a");
    expect(e.frame()).toMatch(/alpha +function/);
    expect(e.frame()).not.toContain("beta");
    await e.type("lpi");
    expect(e.frame()).not.toContain("alpha");
    expect(e.frame()).toContain("alpine");
    expect(questions).toEqual([{ caret: 1, isManual: false }]);
    await e.type("x");
    expect(isOpen()).toBe(false);
  });

  it("chooses with the arrows and accepts with Tab or Enter", async () => {
    const e = await mount("", answerWith(["alpha", "alpine", "apple"]));
    await e.type("a");
    await e.sendKeys(DOWN);
    await e.sendKeys(TAB);
    expect(text()).toBe("alpine");
    expect(isOpen()).toBe(false);
    await e.type(" a");
    await e.sendKeys(UP);
    await e.sendKeys(ENTER);
    expect(text()).toBe("alpine apple");
  });

  it("lets Tab and Shift+Tab indent only while it is closed", async () => {
    const e = await mount("    ", answerWith(["alpha"]));
    await e.sendKeys("\x1b[F");
    await e.type("a");
    expect(isOpen()).toBe(true);
    await e.sendKeys("\x1b[Z");
    expect(text()).toBe("    a");
    expect(isOpen()).toBe(true);
    await e.sendKeys(ESCAPE);
    await e.sendKeys("\x1b[Z");
    expect(text()).toBe("a");
    // This Tab is a single space here, which would otherwise ask for suggestions.
    await e.type("bc");
    await e.sendKeys(ESCAPE);
    await e.sendKeys(TAB);
    expect(text()).toBe("abc ");
    expect(isOpen()).toBe(false);
    await e.sendKeys(TAB);
    expect(text()).toBe("abc     ");
  });

  it("makes a new line with Enter behind a complete word", async () => {
    const e = await mount("", answerWith(["alpha", "alphabet"]));
    await e.type("alpha");
    expect(isOpen()).toBe(true);
    await e.sendKeys(ENTER);
    expect(text()).toBe("alpha\n");
  });

  it("closes with Escape, with a moved caret, with a click, and behind a menu", async () => {
    const e = await mount("", answerWith(["alpha", "alpine"]));
    await e.type("a");
    await e.sendKeys(ESCAPE);
    expect(isOpen()).toBe(false);
    expect(text()).toBe("a");
    await e.type("l");
    expect(isOpen()).toBe(true);
    await e.sendKeys("\x1b[D");
    expect(isOpen()).toBe(false);
    await e.sendKeys("\x1b[C");
    await e.type("p");
    expect(isOpen()).toBe(true);
    await e.click(60, 15);
    expect(isOpen()).toBe(false);
    await e.sendKeys(CTRL_SPACE);
    expect(isOpen()).toBe(true);
    await e.setProps({ isCovered: true });
    expect(isOpen()).toBe(false);
  });

  it("tells the server about a trigger character, and stays open behind it", async () => {
    const e = await mount("", answerWith(["first", "second"]));
    await e.type(".");
    expect(questions).toEqual([{ caret: 1, trigger: ".", isManual: false }]);
    expect(isOpen()).toBe(true);
    await e.type("s");
    await e.sendKeys("\x7f");
    expect(isOpen()).toBe(true);
    await e.sendKeys("\x7f");
    expect(isOpen()).toBe(false);
  });

  it("says so when there is nothing for Ctrl+Space, and keeps quiet otherwise", async () => {
    const e = await mount("", answerWith([]));
    await e.type("a");
    expect(e.frame()).not.toContain("no suggestions");
    await e.sendKeys(CTRL_SPACE);
    expect(e.frame()).toContain("no suggestions");
    await e.type("b");
    expect(e.frame()).not.toContain("no suggestions");
  });

  it("drops an answer that comes after the caret went elsewhere", async () => {
    const waiting: Array<() => void> = [];
    const answer = answerWith(["alpha"]);
    const e = await mount("", async (...question) => {
      await new Promise<void>((resolve) => { waiting.push(resolve); });
      return answer(...question);
    });
    await e.type("a");
    await e.sendKeys("\x1b[D");
    for (const go of waiting) go();
    await e.wait();
    expect(isOpen()).toBe(false);
  });

  it("adds imports above, and keeps the caret behind the name", async () => {
    const edit = { start: 0, end: 0, text: "import { alpha } from './a';\n" };
    const e = await mount("", answerWith(["alpha"], { importFrom: "./a" }, [edit]));
    await e.type("al");
    expect(e.frame()).toMatch(/alpha +\.\/a/);
    await e.sendKeys(TAB);
    expect(text()).toBe("import { alpha } from './a';\nalpha");
    await e.type("(");
    expect(text()).toBe("import { alpha } from './a';\nalpha(");
  });

  it("accepts with a click, and ignores a pointer that only rests there", async () => {
    const e = await mount("", answerWith(["alpha", "alpine", "apple"]));
    await e.hover(8, 5);
    await e.type("a");
    const lines = e.frame().split("\n");
    const y = lines.findIndex((line) => line.includes("alpine"));
    await e.sendKeys(TAB);
    expect(text()).toBe("alpha");
    await e.type(" a");
    const row = e.frame().split("\n")[y];
    await e.click(row.indexOf("alpine") + 1, y);
    expect(text()).toBe("alpha alpine");
    await e.type("!");
    expect(text()).toBe("alpha alpine!");
  });

  it("scrolls a long list with the keys, and stays inside a low panel", async () => {
    const names = Array.from({ length: 50 }, (_, i) => `item${String(i).padStart(2, "0")}`);
    const e = await mount("", answerWith(names), { height: 12 });
    await e.type("i");
    expect(e.frame()).toContain("item00");
    await e.sendKeys(UP);
    expect(e.frame()).toContain("item49");
    expect(e.frame()).not.toContain("item00");
    expect(e.frame().split("\n")[11]).toMatch(/^╰─+╯/);
    await e.sendKeys(DOWN);
    expect(e.frame()).toContain("item00");
  });
});
