/** Tab, Shift+Tab and Enter in the code editor. */
import { afterEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { act } from "react";
import type { TestRendererSetup } from "@opentui/core/testing";
import { createTestRenderer } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { EditorArea } from "../src/app/EditorArea";
import { EDITOR_TEXT_ID } from "../src/editor/editor-panel-props";
import { useEditorStore } from "../src/editor/editor-store";
import { indentDirectionForKey } from "../src/editor/indent-keys";
import { newLine } from "../src/editor/new-line";
import { closingIndent } from "../src/editor/opening-parts";
import { indentAfter, indentStyleOf, shiftedIndent } from "../src/editor/indentation";
import { IndependentScrollEditor } from "../src/editor/IndependentScrollEditor";
import { NO_REPOSITORY } from "../src/version-control/git-status";

const ENTER = "\r";
const TAB = "\t";
const SHIFT_TAB = "\x1b[Z";
const SHIFT_DOWN = "\x1b[1;2B";
const SHIFT_UP = "\x1b[1;2A";
const two = { usesTabs: false, size: 2 };
const four = { usesTabs: false, size: 4 };
const tabs = { usesTabs: true, size: 4 };

describe("Indentation", () => {
  it("finds the style of a file", () => {
    expect(indentStyleOf("a {\n  b {\n    c\n  }\n}", "typescript")).toEqual(two);
    expect(indentStyleOf("a:\n    b:\n        c\n", "python")).toEqual(four);
    expect(indentStyleOf("a {\n\tb\n\t\tc\n}", "typescript")).toEqual(tabs);
    expect(indentStyleOf("/**\n * a\n * b\n * c\n */\nf {\n   a\n}", "typescript")).toEqual({ usesTabs: false, size: 3 });
    expect(indentStyleOf("", "typescript")).toEqual(four);
    expect(indentStyleOf("a", "go")).toEqual(tabs);
    expect(indentStyleOf("a: 1", "yml")).toEqual(two);
  });

  it("goes to the next stop", () => {
    expect(indentAfter("", two)).toBe("  ");
    expect(indentAfter("abc", four)).toBe(" ");
    expect(indentAfter("日", four)).toBe("  ");
    expect(indentAfter("abc", tabs)).toBe("\t");
  });

  it("moves lines to a stop, and keeps the stars of a comment in place", () => {
    expect(shiftedIndent("   a", "in", two)).toBe("    ");
    expect(shiftedIndent("   a", "out", two)).toBe("  ");
    expect(shiftedIndent("a", "out", two)).toBe("");
    expect(shiftedIndent("\ta", "out", four)).toBe("");
    expect(shiftedIndent("    a", "in", tabs)).toBe("\t\t");
    expect(shiftedIndent(" * a", "in", four)).toBe("     ");
    expect(shiftedIndent("     * a", "out", four)).toBe(" ");
  });

  /** `|` is the caret, in the text before and after Enter. */
  const enter = (before: string, filetype = "typescript", style = two) => {
    const at = before.indexOf("|");
    const text = before.replace("|", "");
    const { start, end, beforeCaret, afterCaret } = newLine(text, at, at, filetype, style);
    return `${text.slice(0, start)}${beforeCaret}|${afterCaret}${text.slice(end)}`;
  };

  it("keeps the indentation in a new line", () => {
    expect(enter("  a;|\nb")).toBe("  a;\n  |\nb");
    expect(enter("  a| b")).toBe("  a\n  | b");
    expect(enter("|  a")).toBe("\n|  a");
    expect(enter("\ta|", "text")).toBe("\ta\n\t|");
    expect(enter("a\n    |\nb")).toBe("a\n\n    |\nb");
    expect(enter("  /**\n   */|")).toBe("  /**\n   */\n  |");
  });

  it("goes one step further in behind an opening bracket, and puts the closing one on its own line", () => {
    expect(enter("  f(() => {|")).toBe("  f(() => {\n    |");
    expect(enter("  f({ | })")).toBe("  f({ \n    |\n  })");
    expect(enter("[| a]")).toBe("[\n  |a]");
    expect(enter("\ta {|}", "go", tabs)).toBe("\ta {\n\t\t|\n\t}");
    expect(enter("// see (|")).toBe("// see (\n|");
    expect(enter("* {|}", "css")).toBe("* {\n  |\n}");
    expect(enter("a (|", "text")).toBe("a (\n|");
    expect(enter("def f():|", "python", four)).toBe("def f():\n    |");
    expect(enter("a:|", "typescript")).toBe("a:\n|");
    expect(enter("{\n|")).toBe("{\n\n|");
  });

  it("does the same behind an opening tag", () => {
    expect(enter("  <p>|</p>", "html")).toBe("  <p>\n    |\n  </p>");
    expect(enter("<a b={() => 1}>|", "tsx")).toBe("<a b={() => 1}>\n  |");
    expect(enter("<>|</>", "tsx")).toBe("<>\n  |\n</>");
    expect(enter("<Link>|", "tsx")).toBe("<Link>\n  |");
    expect(enter("<div>\n  <br>|", "html")).toBe("<div>\n  <br>\n  |");
    expect(enter("<div>\n  <b/>|", "tsx")).toBe("<div>\n  <b/>\n  |");
    expect(enter("<div>\n  <!-- a -->|", "html")).toBe("<div>\n  <!-- a -->\n  |");
    expect(enter("<p>a</p>|", "html")).toBe("<p>a</p>\n|");
    expect(enter("const a: B<C>|")).toBe("const a: B<C>\n|");
    expect(enter("{#if a}|{/if}", "svelte")).toBe("{#if a}\n  |\n{/if}");
  });

  it("finds where the end of a block belongs", () => {
    expect(closingIndent("  a {\n    b {}\n    ", "}", "typescript")).toBe("  ");
    expect(closingIndent("a {\n  b", "}", "typescript")).toBeNull();
    expect(closingIndent("    ", "}", "typescript")).toBeNull();
    expect(closingIndent("  <div>\n    <b/>\n    <p>x</p>\n    <", "/", "tsx")).toBe("  ");
    expect(closingIndent("<div>\n  <>\n    <", "/", "tsx")).toBe("  ");
    expect(closingIndent("  <ul>\n    <br>\n    <", "/", "html")).toBe("  ");
    expect(closingIndent("a\n  <", "/", "typescript")).toBeNull();
  });

  it("leaves Tab with other modifiers alone", () => {
    const key = { name: "tab", ctrl: false, shift: false, meta: false, super: false };
    expect(indentDirectionForKey(key)).toBe("in");
    expect(indentDirectionForKey({ ...key, shift: true })).toBe("out");
    expect(indentDirectionForKey({ ...key, ctrl: true })).toBeNull();
    expect(indentDirectionForKey({ ...key, name: "a" })).toBeNull();
  });
});

describe("Tab and Shift+Tab in the editor", () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "oberon-indent-"));
  const file = path.join(folder, "a.ts");
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;
  const store = () => useEditorStore.getState();
  const content = () => store().tabs[0].content;
  const settle = async () => {
    await Bun.sleep(110);
    await setup.flush();
  };
  const send = async (...keys: string[]) => {
    for (const key of keys) setup.renderer.stdin.emit("data", Buffer.from(key));
    await settle();
  };
  const textarea = () => {
    const element = setup.renderer.root.findDescendantById(EDITOR_TEXT_ID);
    if (!(element instanceof IndependentScrollEditor)) throw new Error("no editor");
    return element;
  };
  const caret = () => {
    const { row, col } = textarea().logicalCursor;
    return [row, col];
  };
  const mount = async (text: string) => {
    fs.writeFileSync(file, text);
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    store().closeAll();
    setup = await createTestRenderer({ width: 60, height: 20, kittyKeyboard: true });
    root = createRoot(setup.renderer);
    store().open(file);
    act(() => root.render(<EditorArea width={60} focused git={{ ...NO_REPOSITORY, isRead: false }} changeOf={() => undefined} onSelect={() => {}} />));
    await settle();
  };
  const unmount = async () => {
    act(() => root.unmount());
    await setup.dispose();
  };
  const mountAgain = async (text: string) => {
    await unmount();
    await mount(text);
  };
  afterEach(async () => {
    await unmount();
    store().closeAll();
    globalThis.IS_REACT_ACT_ENVIRONMENT = false;
  });

  const CODE = "a {\n  b;\n\n  c;\n}\n";

  it("indents at the caret, and outdents the line from anywhere in it", async () => {
    await mount(CODE);
    textarea().setCursor(1, 4);
    await send(TAB);
    expect(content()).toBe("a {\n  b;  \n\n  c;\n}\n");
    await send(SHIFT_TAB);
    expect(content()).toBe("a {\nb;  \n\n  c;\n}\n");
    expect(caret()).toEqual([1, 4]);
    await send(SHIFT_TAB);
    expect(content()).toBe("a {\nb;  \n\n  c;\n}\n");
    act(() => store().stepHistory("undo"));
    act(() => store().stepHistory("undo"));
    expect(content()).toBe(CODE);
  });

  it("moves all selected lines, again and again, without empty ones", async () => {
    await mount(CODE);
    textarea().setCursor(1, 2);
    await send(SHIFT_DOWN, SHIFT_DOWN);
    const selected = textarea().getSelectedText();
    await send(TAB);
    expect(content()).toBe("a {\n    b;\n\n    c;\n}\n");
    expect(textarea().getSelectedText().replaceAll(" ", "")).toBe(selected.replaceAll(" ", ""));
    await send(TAB);
    expect(content()).toBe("a {\n      b;\n\n      c;\n}\n");
    await send(SHIFT_TAB, SHIFT_TAB, SHIFT_TAB);
    expect(content()).toBe("a {\nb;\n\nc;\n}\n");
    act(() => store().stepHistory("undo"));
    expect(content()).toBe(CODE);
  });

  it("goes on with the selection in both directions", async () => {
    // OpenTUI also selects the character under the caret.
    await mount("a\nb\nc\nd\ne\n");
    await send(SHIFT_DOWN);
    expect(textarea().getSelectedText()).toBe("a\nb");
    await send(TAB, SHIFT_DOWN);
    expect(content()).toBe("    a\n    b\nc\nd\ne\n");
    expect(textarea().getSelectedText()).toBe("    a\n    b\nc");
    textarea().setCursor(4, 0);
    await send(SHIFT_UP, TAB, SHIFT_UP);
    expect(content()).toBe("    a\n    b\nc\n    d\n    e\n");
    expect(textarea().getSelectedText()).toStartWith("c\n    d\n");
  });

  it("leaves out the last line if nothing in it is selected", async () => {
    await mount("a\nb\n");
    textarea().setSelection(0, 2);
    await send(TAB);
    expect(content()).toBe("    a\nb\n");
  });

  it("replaces a selection within a line, but moves a line that is selected as a whole", async () => {
    await mount("  abc\n");
    textarea().setSelection(3, 4);
    await send(TAB);
    expect(content()).toBe("  a c\n");
    textarea().setSelection(0, 5);
    await send(TAB);
    expect(content()).toBe("    a c\n");
    expect(textarea().getSelectedText()).toBe("    a c");
  });

  it("uses tabs in a file with tabs", async () => {
    await mount("a {\n\tb\n}\n");
    textarea().setCursor(1, 3);
    await send(TAB);
    expect(content()).toBe("a {\n\tb\t\n}\n");
    await send(SHIFT_TAB);
    expect(content()).toBe("a {\nb\t\n}\n");
  });

  it("writes a block with Enter, and takes each line back in one step", async () => {
    await mount("");
    await setup.mockInput.typeText("f({");
    await send(ENTER);
    await setup.mockInput.typeText("a,");
    await send(ENTER);
    expect(content()).toBe("f({\n    a,\n    ");
    await setup.mockInput.typeText("})");
    await settle();
    expect(content()).toBe("f({\n    a,\n})");
    await send(ENTER, ENTER);
    expect(content()).toBe("f({\n    a,\n})\n\n");
    act(() => store().stepHistory("undo"));
    expect(content()).toBe("f({\n    a,\n})\n");
  });

  it("puts the caret between two brackets, and replaces a selection", async () => {
    await mount(CODE);
    textarea().setSelection(3, 14);
    await send(ENTER);
    expect(content()).toBe("a {\n  |\n}\n".replace("|", ""));
    expect(caret()).toEqual([1, 2]);
    await mountAgain("  日f()\n");
    textarea().setCursor(0, 6);
    await send(ENTER);
    expect(content()).toBe("  日f(\n    \n  )\n");
    expect(caret()).toEqual([1, 4]);
  });

  it("keeps folded blocks folded and moves their hidden lines", async () => {
    await mount("f {\n  a\n  b\n}\nend\n");
    act(() => textarea().changeFolds([{ start: 0, end: 2 }], 0));
    textarea().setCursor(0, 0);
    await send(SHIFT_DOWN, TAB);
    expect(content()).toBe("  f {\n    a\n    b\n  }\nend\n");
    expect(textarea().folds).toEqual([{ start: 0, end: 2 }]);
  });

  it("moves many lines without a long wait", async () => {
    await mount("  line of some length;\n".repeat(5000));
    textarea().setSelection(0, 5000 * 25);
    const start = performance.now();
    textarea().handleKeyPress({ name: "tab" } as never);
    expect(performance.now() - start).toBeLessThan(500);
    expect(content()).toBe("    line of some length;\n".repeat(5000));
  });
});
