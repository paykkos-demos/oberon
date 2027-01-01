import { describe, expect, it } from "bun:test";
import { foldCommandForKey } from "../src/editor/fold-keys";
import { blockAtCaret, foldMarks } from "../src/editor/fold-marks";
import { HiddenLines } from "../src/editor/hidden-lines";
import { moveBlocks, moveFolds } from "../src/editor/move-folds";

describe("HiddenLines", () => {
  // Lines 2 to 4 and 7 to 9 of 0 to 9 are hidden. The second block also has one inside.
  const hidden = new HiddenLines([{ start: 7, end: 8 }, { start: 1, end: 4 }, { start: 6, end: 9 }]);

  it("converts between lines and rows", () => {
    expect(Array.from({ length: 10 }, (_, line) => hidden.rowOf(line))).toEqual([0, 1, 1, 1, 1, 2, 3, 3, 3, 3]);
    expect([0, 1, 2, 3, 4].map((row) => hidden.lineAt(row))).toEqual([0, 1, 5, 6, 10]);
    expect(hidden.countRows(10)).toBe(4);
    expect([1, 2, 4, 5].map((line) => hidden.isHidden(line))).toEqual([false, true, true, false]);
  });

  it("splits what is on screen into runs of lines", () => {
    expect(hidden.runs(0, 20, 12)).toEqual([{ line: 0, count: 2 }, { line: 5, count: 2 }, { line: 10, count: 2 }]);
    expect(hidden.runs(1, 2, 12)).toEqual([{ line: 1, count: 1 }, { line: 5, count: 1 }]);
  });
});

describe("Folded blocks after an edit", () => {
  const text = "a\nb {\n  c\n}\nd";
  const fold = { start: 1, end: 2 };
  const after = (next: string) => moveFolds([fold], text, next);

  it("moves them with the lines above", () => {
    expect(after(`x\n${text}`)).toEqual([{ start: 2, end: 3 }]);
    expect(after(text.slice(2))).toEqual([{ start: 0, end: 1 }]);
    expect(after(text.replace("b", "b\nb"))).toEqual([{ start: 2, end: 3 }]);
  });

  it("leaves them alone for edits in their first line and below", () => {
    expect(after(text.replace("b", "bb"))).toEqual([fold]);
    expect(after(text.replace("{", "{ x"))).toEqual([fold]);
    expect(after(text.replace("}", "\n}"))).toEqual([fold]);
  });

  it("opens them when hidden lines change", () => {
    expect(after(text.replace("c", "cc"))).toEqual([]);
    expect(after(text.replace("{", "{\n"))).toEqual([]);
    expect(after(text.replace("\n}", "}"))).toEqual([]);
    expect(after("a\nd")).toEqual([]);
  });

  it("keeps the marks of blocks close until the text is read again", () => {
    expect(moveBlocks([fold], text, text.replace("  c", "  x\n  c"))).toEqual([{ start: 1, end: 3 }]);
    expect(moveBlocks([fold], text, `x\n${text}`)).toEqual([{ start: 2, end: 3 }]);
  });
});

describe("Keys for folding", () => {
  const key = { ctrl: false, super: false, shift: false, meta: false };

  it("are those of VS Code", () => {
    expect(foldCommandForKey({ ...key, name: "[", super: true, meta: true }, true)).toBe("fold");
    expect(foldCommandForKey({ ...key, name: "]", ctrl: true, meta: true }, true)).toBe("unfold");
    expect(foldCommandForKey({ ...key, name: "[", ctrl: true, shift: true }, false)).toBe("fold");
    expect(foldCommandForKey({ ...key, name: "}", ctrl: true }, false)).toBe("unfold");
    expect(foldCommandForKey({ ...key, name: "5", ctrl: true, meta: true }, true)).toBe("fold");
    expect(foldCommandForKey({ ...key, name: "5", ctrl: true, shift: true }, false)).toBeNull();
    expect(foldCommandForKey({ ...key, name: "[" }, false)).toBeNull();
    expect(foldCommandForKey({ ...key, name: "[", ctrl: true }, false)).toBeNull();
    expect(foldCommandForKey({ ...key, name: "[", meta: true }, true)).toBeNull();
  });

  it("fold the innermost open block around the caret, and then the next one", () => {
    const folds = [{ start: 0, end: 9 }, { start: 2, end: 5 }];
    const painted = { path: "/a", content: "", brackets: new Map<number, number>(), folds };
    expect(blockAtCaret(foldMarks(painted, "", []), 3, "fold")).toBe(2);
    expect(blockAtCaret(foldMarks(painted, "", [folds[1]]), 2, "fold")).toBe(0);
    expect(blockAtCaret(foldMarks(painted, "", [folds[1]]), 2, "unfold")).toBe(2);
    expect(blockAtCaret(foldMarks(painted, "", []), 2, "unfold")).toBeNull();
  });
});
