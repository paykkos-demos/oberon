import { describe, expect, it } from "bun:test";
import { changedPart, NO_HISTORY, recordEdit, takeStep, type HistoryStep, type UndoHistory } from "../src/shared/undo-history";
import { menuItemForKey } from "../src/menus/menu-shortcuts";
import { redoKeyName } from "../src/shared/undo-keys";

/** A text of one line with a caret, marked as `|`. */
function createText(marked: string) {
  let caret = marked.indexOf("|");
  let text = marked.replace("|", "");
  let history: UndoHistory = NO_HISTORY;
  const at = (col: number) => ({ row: 0, col });
  const edit = (next: string, index: number) => {
    history = recordEdit(history, text, next, { before: at(caret), after: at(index), index });
    [text, caret] = [next, index];
  };
  const insert = (part: string) => edit(text.slice(0, caret) + part + text.slice(caret), caret + part.length);
  return {
    type: (part: string) => [...part].forEach(insert),
    paste: insert,
    backspace: () => edit(text.slice(0, caret - 1) + text.slice(caret), caret - 1),
    delete: () => edit(text.slice(0, caret) + text.slice(caret + 1), caret),
    moveTo: (col: number) => (caret = col),
    /** All texts on the way back or forward. */
    all(step: HistoryStep) {
      const texts: string[] = [];
      for (let result = takeStep(history, step, text); result; result = takeStep(history, step, text)) {
        ({ history, text } = result);
        caret = result.caret.col;
        texts.push(`${text.slice(0, caret)}|${text.slice(caret)}`);
      }
      return texts;
    },
  };
}

describe("undo history", () => {
  it("undoes typing word by word, and redoes it", () => {
    const text = createText("|");
    text.type("one two");
    expect(text.all("undo")).toEqual(["one|", "|"]);
    expect(text.all("redo")).toEqual(["one|", "one two|"]);
  });

  it("starts a step when the caret moved, and when the kind of edit changes", () => {
    const text = createText("aaa|");
    text.type("a");
    text.moveTo(1);
    text.type("a");
    text.backspace();
    text.backspace();
    text.delete();
    text.delete();
    expect(text.all("undo")).toEqual(["|aaa", "aa|aaa", "a|aaa", "aaa|"]);
  });

  it("keeps a paste and a line break apart from typing", () => {
    const text = createText("|");
    text.type("a");
    text.paste("bcd");
    text.type("e\nf");
    expect(text.all("undo")).toEqual(["abcde|", "abcd|", "a|", "|"]);
  });

  it("drops what could be redone after a new edit, which does not join an old step", () => {
    const text = createText("|");
    text.type("a b");
    expect(text.all("undo")).toHaveLength(2);
    text.type("x");
    expect(text.all("redo")).toEqual([]);
    expect(text.all("undo")).toEqual(["|"]);
  });

  it("finds the changed part next to the caret", () => {
    expect(changedPart("aaa", "aaaa", 2)).toEqual({ start: 1, oldEnd: 1, end: 2 });
    expect(changedPart("same", "same")).toEqual({ start: 0, oldEnd: 0, end: 0 });
  });
});

describe("undo keys", () => {
  const key = { name: "z", ctrl: false, super: false, shift: false };

  it("are the ones of VS Code on macOS", () => {
    expect(menuItemForKey({ ...key, super: true }, true)).toBe("undo");
    expect(menuItemForKey({ ...key, super: true, shift: true }, true)).toBe("redo");
    expect(menuItemForKey({ ...key, name: "y", super: true }, true)).toBeNull();
    expect(redoKeyName(true, "WezTerm")).toBe("Shift+Cmd+Z");
  });

  it("are the ones of VS Code on Linux and Windows, which also work on macOS", () => {
    for (const isMac of [false, true]) {
      expect(menuItemForKey({ ...key, ctrl: true }, isMac)).toBe("undo");
      expect(menuItemForKey({ ...key, ctrl: true, shift: true }, isMac)).toBe("redo");
      expect(menuItemForKey({ ...key, name: "y", ctrl: true }, isMac)).toBe("redo");
    }
    expect(menuItemForKey({ ...key, super: true }, false)).toBeNull();
    expect(redoKeyName(false, undefined)).toBe("Ctrl+Y");
    expect(redoKeyName(true, "iTerm.app")).toBe("Ctrl+Shift+Z");
  });
});
