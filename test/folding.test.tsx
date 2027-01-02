import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { act } from "react";
import { rgbToHex } from "@opentui/core";
import { createTestRenderer, type TestRendererSetup } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { EditorArea } from "../src/app/EditorArea";
import { useEditorStore } from "../src/editor/editor-store";
import { palette } from "../src/shared/theme";
import { pointerFor } from "../src/shared/mouse-pointer";
import { NO_REPOSITORY } from "../src/version-control/git-status";

const CODE = `function a() {
  one();
  two();
}
const mid = 1;
class B {
  run() {
    deep();
  }
}
end();
${Array.from({ length: 40 }, (_, i) => `tail${i};`).join("\n")}
`;
const WIDTH = 50;
const UP = "\x1b[A";
const DOWN = "\x1b[B";
const RIGHT = "\x1b[C";
const LEFT = "\x1b[D";
const SHIFT_DOWN = "\x1b[1;2B";
const BACKSPACE = "\x7f";

describe("Folding in the editor", () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "oberon-folds-"));
  const file = path.join(folder, "a.ts");
  const other = path.join(folder, "b.py");
  fs.writeFileSync(other, "def f():\n    hidden_py\n\nlast\n");
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;
  const store = () => useEditorStore.getState();

  const settle = async (ms = 110) => {
    await Bun.sleep(ms);
    await setup.flush();
  };
  const painted = () => settle(300);
  const run = async (action: () => void) => {
    act(action);
    await painted();
  };
  const send = async (...keys: string[]) => {
    for (const key of keys) setup.renderer.stdin.emit("data", Buffer.from(key));
    await settle();
  };
  const type = async (text: string) => {
    await setup.mockInput.typeText(text);
    await settle();
  };
  const rows = () => setup.captureCharFrame().split("\n");
  /** The rows of the text with their marks and numbers, without the frame. */
  const shown = (count: number) => rows().slice(2, 2 + count).map((row) => row.slice(2, WIDTH - 2).replace(/[▲▼█▀▄▌▐]/g, "").trimEnd());
  const rowOf = (text: string) => {
    const y = rows().findIndex((row) => row.includes(text));
    expect(y).toBeGreaterThanOrEqual(0);
    return y;
  };
  const click = async (x: number, y: number) => {
    await setup.mockMouse.click(x, y);
    await settle();
  };
  const clickText = (text: string, at = 0) => click(rows()[rowOf(text)].indexOf(text) + at, rowOf(text));
  const toggle = (text: string) => click(2, rowOf(text));
  const content = () => store().tabs.find((tab) => tab.path === file)?.content;
  const caretRow = () => {
    const { x, y, visible } = setup.renderer.getCursorState();
    return visible ? { x: x - 1, y: y - 1 } : null;
  };
  const selected = () => setup.renderer.getSelection()?.getSelectedText();

  const mount = async (code = CODE) => {
    fs.writeFileSync(file, code);
    store().closeAll();
    store().open(file);
    setup = await createTestRenderer({ width: WIDTH, height: 18, kittyKeyboard: true });
    root = createRoot(setup.renderer);
    act(() => root.render(<EditorArea width={WIDTH} focused git={{ ...NO_REPOSITORY, isRead: false }} changeOf={() => undefined} onSelect={() => {}} />));
    await painted();
  };

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    await mount();
  });
  afterEach(async () => {
    act(() => root.unmount());
    await setup.dispose();
    globalThis.IS_REACT_ACT_ENVIRONMENT = false;
  });

  it("marks every block, and folds and opens it with a click", async () => {
    expect(shown(7)).toEqual([
      " ▾  1 function a() {", "    2   one();", "    3   two();", "    4 }", "    5 const mid = 1;", " ▾  6 class B {", " ▾  7   run() {",
    ]);
    await toggle("function a");
    expect(shown(4)).toEqual([" ▸  1 function a() { ⋯", "    4 }", "    5 const mid = 1;", " ▾  6 class B {"]);
    expect(content()).toBe(CODE);
    await toggle("function a");
    expect(shown(2)).toEqual([" ▾  1 function a() {", "    2   one();"]);
    expect(store().folds[file]).toEqual([]);
  });

  it("keeps an inner block folded while the outer one is", async () => {
    await toggle("run()");
    await toggle("class B");
    expect(shown(7).slice(5)).toEqual([" ▸  6 class B { ⋯", "   10 }"]);
    await toggle("class B");
    expect(shown(8).slice(5)).toEqual([" ▾  6 class B {", " ▸  7   run() { ⋯", "    9   }"]);
  });

  it("opens a block with a click on the mark behind its first line", async () => {
    await toggle("function a");
    const x = rows()[rowOf("⋯")].indexOf("⋯");
    await setup.mockMouse.moveTo(x, rowOf("⋯"));
    await settle();
    const span = setup.captureSpans().lines[rowOf("⋯")].spans.find(({ text }) => text.includes("⋯"));
    expect(span && rgbToHex(span.bg)).toBe(palette.surfaceHover);
    await click(x, rowOf("⋯"));
    expect(shown(2)[1]).toBe("    2   one();");
  });

  it("has a hand over the marks and a hover effect", async () => {
    await toggle("function a");
    const pointers: string[] = [];
    setup.renderer.root.onMouseMove = (event) => pointers.push(pointerFor(event));
    for (const x of [2, 4, 8, rows()[2].indexOf("⋯")]) await setup.mockMouse.moveTo(x, 2);
    expect(pointers).toEqual(["pointer", "text", "text", "pointer"]);
    await setup.mockMouse.moveTo(2, 2);
    await settle();
    const span = setup.captureSpans().lines[2].spans.find(({ text }) => text.includes("▸"));
    expect(span && [rgbToHex(span.fg), rgbToHex(span.bg)]).toEqual([palette.highlight, palette.surfaceHover]);
  });

  it("places the caret and types in the right line below a folded block", async () => {
    await toggle("function a");
    await clickText("mid");
    expect(caretRow()?.y).toBe(rowOf("mid"));
    await type("x");
    expect(content()).toBe(CODE.replace("mid", "xmid"));
    expect(caretRow()).toEqual({ x: rows()[rowOf("xmid")].indexOf("mid"), y: rowOf("xmid") });
    expect(shown(2)).toEqual([" ▸  1 function a() { ⋯", "    4 }"]);
  });

  it("moves the caret over folded lines", async () => {
    await toggle("function a");
    await clickText("function a");
    await send(DOWN);
    expect(store().folds[file]).toHaveLength(1);
    expect(caretRow()?.y).toBe(3);
    await send(UP);
    expect(caretRow()?.y).toBe(2);
    await clickText("}", 0);
    await send(LEFT);
    expect(caretRow()).toEqual({ x: rows()[2].indexOf("{") + 1, y: 2 });
    await send(RIGHT);
    expect(caretRow()).toEqual({ x: rows()[3].indexOf("}"), y: 3 });
    expect(store().folds[file]).toHaveLength(1);
  });

  it("moves the caret out of a block that is folded", async () => {
    await clickText("two");
    await toggle("function a");
    expect(caretRow()).toEqual({ x: rows()[2].indexOf("{") + 1, y: 2 });
  });

  it("selects folded lines with the mouse and the keyboard, and shows that", async () => {
    await toggle("function a");
    const y = rowOf("function a");
    const x = rows()[y].indexOf("function");
    await setup.mockMouse.drag(x, y, x + 4, y + 2);
    await settle();
    expect(selected()).toBe("function a() {\n  one();\n  two();\n}\nconst");
    const closing = setup.captureSpans().lines[y + 1].spans.find(({ text }) => text.includes("}"));
    const end = setup.captureSpans().lines[y + 3].spans.find(({ text }) => text.includes("class"));
    expect(closing?.bg).not.toEqual(end?.bg);

    // A click in the same place right away would be a double-click.
    await clickText("end()");
    await clickText("function a");
    await send(SHIFT_DOWN);
    expect(selected()?.startsWith("function a() {\n  one();\n  two();\n")).toBe(true);
    await send(SHIFT_DOWN);
    expect(selected()?.startsWith("function a() {\n  one();\n  two();\n}\n")).toBe(true);
    await send(BACKSPACE);
    expect(content()?.startsWith("onst mid = 1;")).toBe(true);
    expect(store().folds[file]).toEqual([]);
  });

  it("moves folded blocks along with edits above, and opens one that an edit reaches", async () => {
    await toggle("class B");
    await clickText("function a");
    await send("\r");
    await painted();
    expect(store().folds[file]).toEqual([{ start: 6, end: 9 }]);
    expect(shown(8).slice(6)).toEqual([" ▸  7 class B { ⋯", "   11 }"]);
    await run(() => store().stepHistory("undo"));
    expect(store().folds[file]).toEqual([{ start: 5, end: 8 }]);

    await clickText("class B {", 9);
    await send("\r");
    expect(store().folds[file]).toEqual([]);
    expect(content()).toBe(CODE.replace("class B {", "class B {\n  "));
  });

  it("keeps a block folded for Enter in front of its last line", async () => {
    await toggle("function a");
    await click(rows()[3].indexOf("}"), 3);
    await send("\r");
    expect(content()).toBe(CODE.replace("two();\n}", "two();\n\n}"));
    expect(store().folds[file]).toEqual([{ start: 0, end: 2 }]);
  });

  it("folds and opens the block at the caret with the keys of VS Code", async () => {
    await clickText("deep");
    // Ctrl with Option or Shift, and [ or ].
    const modifiers = process.platform === "darwin" ? 7 : 6;
    await send(`\x1b[91;${modifiers}u`);
    expect(store().folds[file]).toEqual([{ start: 6, end: 7 }]);
    await send(`\x1b[91;${modifiers}u`);
    expect(store().folds[file]).toHaveLength(2);
    await send(`\x1b[93;${modifiers}u`);
    expect(store().folds[file]).toEqual([{ start: 6, end: 7 }]);
  });

  it("opens a block when Backspace reaches its last line", async () => {
    await toggle("function a");
    await click(rows()[3].indexOf("}"), 3);
    await send(BACKSPACE);
    expect(content()).toBe(CODE.replace("two();\n}", "two();}"));
    expect(store().folds[file]).toEqual([]);
  });

  it("opens a block for undo and for a jump into it", async () => {
    await clickText("two", 3);
    await type("x");
    await toggle("function a");
    await run(() => store().stepHistory("undo"));
    expect(shown(3)[2]).toBe("    3   two();");
    await toggle("function a");
    await run(() => store().openAt(file, { line: 2, character: 2 }));
    expect(caretRow()?.y).toBe(rowOf("two"));
    await toggle("function a");
    await toggle("class B");
    await run(() => store().openAt(file, { line: 40, character: 0 }));
    expect(store().folds[file]).toHaveLength(2);
    expect(caretRow()?.y).toBe(rowOf("tail29"));
  });

  it("scrolls over folded lines and follows the caret", async () => {
    await toggle("function a");
    for (let i = 0; i < 40; i++) await setup.mockMouse.scroll(10, 6, "down");
    await settle();
    const last = rows().findLast((row) => /\d/.test(row)) ?? "";
    expect(last).toContain("52");
    expect(caretRow()).toBeNull();
    for (let i = 0; i < 60; i++) await setup.mockMouse.scroll(10, 6, "up");
    await settle();
    expect(shown(2)).toEqual([" ▸  1 function a() { ⋯", "    4 }"]);
    await clickText("function a");
    await send(...Array<string>(20).fill(DOWN));
    expect(caretRow()?.y).toBe(rowOf("tail11"));
    await send(...Array<string>(20).fill(UP));
    expect(caretRow()?.y).toBe(2);
    expect(shown(1)[0]).toContain("⋯");
  });

  it("keeps the folded blocks of each tab", async () => {
    await toggle("function a");
    await run(() => store().open(other));
    expect(shown(3)).toEqual([" ▾ 1 def f():", "   2     hidden_py", "   3"]);
    await toggle("def f");
    expect(shown(3)).toEqual([" ▸ 1 def f(): ⋯", "   3", "   4 last"]);
    await run(() => store().activate(file));
    expect(shown(2)).toEqual([" ▸  1 function a() { ⋯", "    4 }"]);
    await run(() => store().activate(other));
    expect(shown(1)).toEqual([" ▸ 1 def f(): ⋯"]);
    await run(() => store().close(other));
    expect(store().folds).toEqual({ [file]: [{ start: 0, end: 2 }] });
  });

  it("stays in place when the text ends in a folded block", async () => {
    act(() => root.unmount());
    await setup.dispose();
    await mount("x\ndef:\n  one\n  two");
    await toggle("def");
    expect(shown(3)).toEqual(["1 x".padStart(6), " ▸ 2 def: ⋯", ""]);
    await clickText("def");
    await send(DOWN);
    expect(caretRow()?.y).toBe(3);
    await click(20, 10);
    expect(caretRow()).toEqual({ x: rows()[3].indexOf(":") + 1, y: 3 });
    expect(store().folds[file]).toHaveLength(1);
  });

  it("keeps the view after a resize and survives tiny sizes", async () => {
    await toggle("function a");
    for (const [width, height] of [[20, 6], [50, 30], [50, 18]]) {
      setup.resize(width, height);
      await settle();
    }
    expect(shown(2)).toEqual([" ▸  1 function a() { ⋯", "    4 }"]);
  });
});
