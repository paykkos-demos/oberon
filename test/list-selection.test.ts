import { describe, expect, it } from "bun:test";
import { menuItemForKey } from "../src/menus/menu-shortcuts";
import { clickRow, keepVisible, NO_SELECTION, rowFromCursor, selectOnly, type ListSelection } from "../src/shared/list-selection";
import { isPrimaryClick, isPrimaryKey, isQuitKey, primaryKeyName, primaryName } from "../src/shared/primary-modifier";

const order = ["a", "b", "c", "d", "e", "f"];

describe("list selection", () => {
  /** Clicks rows one after another: "b" is a click, "+b" adds or removes, ">b" selects a range. */
  const click = (...clicks: string[]) => {
    const step = (state: ListSelection, text: string) =>
      clickRow(state, text.at(-1)!, { shift: text.startsWith(">"), primary: text.startsWith("+") }, order);
    return clicks.reduce(step, NO_SELECTION);
  };
  const selected = (...clicks: string[]) => [...click(...clicks).selected].join("");

  it("replaces the selection on a click, and adds or removes with the main modifier", () => {
    expect(selected("a", "c")).toBe("c");
    expect(selected("a", "+c", "+d")).toBe("acd");
    expect(selected("a", "+c", "+a")).toBe("c");
    expect(selected("a", "+a")).toBe("");
  });

  it("selects ranges in both directions, and shrinks them", () => {
    expect(selected("c", ">e")).toBe("cde");
    expect(selected("c", ">e", ">d")).toBe("cd");
    expect(selected("c", ">e", ">a")).toBe("abc");
    expect(selected(">c")).toBe("c");
  });

  it("keeps selected rows apart from the range, and starts at a row that was just removed", () => {
    expect(selected("a", "+d", ">f")).toBe("adef");
    expect(selected("a", "+d", ">f", ">e")).toBe("ade");
    expect(selected("b", ">e", "+c", ">d")).toBe("cd");
  });

  it("starts over when the anchor is gone, and at the cursor without an anchor", () => {
    const modifiers = { shift: true, primary: false };
    expect(clickRow(selectOnly("gone"), "b", modifiers, order)).toEqual(selectOnly("b"));
    expect([...clickRow({ ...NO_SELECTION, cursor: "b" }, "d", modifiers, order).selected]).toEqual(["b", "c", "d"]);
  });

  it("moves the cursor and stops at both ends", () => {
    expect(rowFromCursor(NO_SELECTION, 1, order)).toBe("a");
    expect(rowFromCursor(NO_SELECTION, -1, order)).toBe("f");
    expect(rowFromCursor(selectOnly("a"), -1, order)).toBe("a");
    expect(rowFromCursor(selectOnly("f"), 1, order)).toBe("f");
    expect(rowFromCursor(NO_SELECTION, 1, [])).toBeNull();
  });

  it("drops only rows that are no longer visible", () => {
    const state = click("a", "+c");
    expect(keepVisible(state, order)).toBe(state);
    expect([...keepVisible(state, ["b", "c"]).selected]).toEqual(["c"]);
  });
});

describe("primary modifier", () => {
  const none = { shift: false, alt: false, ctrl: false };
  const key = { name: "w", ctrl: false, super: false, shift: false };

  it("is Cmd on macOS and Ctrl elsewhere", () => {
    expect([primaryName(true), primaryName(false)]).toEqual(["Cmd", "Ctrl"]);
    expect(isQuitKey({ ...key, super: true }, true)).toBe(true);
    expect(isQuitKey({ ...key, ctrl: true }, true)).toBe(false);
    expect(isQuitKey({ ...key, ctrl: true }, false)).toBe(true);
    expect(isQuitKey({ ...key, super: true }, false)).toBe(false);
    expect(isPrimaryKey({ ...key, super: true }, true)).toBe(true);
    expect(isPrimaryKey({ ...key, super: true }, false)).toBe(false);
  });

  it("names Cmd for other keys only in the bundled terminal, because others keep them", () => {
    expect(primaryKeyName(true, "WezTerm")).toBe("Cmd");
    expect(primaryKeyName(true, "iTerm.app")).toBe("Ctrl");
    expect(primaryKeyName(false, "WezTerm")).toBe("Ctrl");
  });

  it("opens a folder with O, on macOS also with Ctrl", () => {
    const o = { ...key, name: "o" };
    expect(menuItemForKey({ ...o, ctrl: true }, false)).toBe("open-folder");
    expect(menuItemForKey({ ...o, super: true }, true)).toBe("open-folder");
    expect(menuItemForKey({ ...o, ctrl: true }, true)).toBe("open-folder");
    expect(menuItemForKey({ ...key, super: true }, true)).toBe("exit");
    expect(menuItemForKey(o, false)).toBeNull();
    expect(menuItemForKey({ ...o, ctrl: true, shift: true }, false)).toBeNull();
  });

  it("is Alt with the mouse in iTerm2 only", () => {
    expect(isPrimaryClick({ ...none, alt: true }, true, true)).toBe(true);
    expect(isPrimaryClick({ ...none, alt: true }, true, false)).toBe(false);
    expect(isPrimaryClick({ ...none, alt: true }, false, true)).toBe(false);
    expect(isPrimaryClick({ ...none, ctrl: true }, true, false)).toBe(true);
    expect(isPrimaryClick(none, true, true)).toBe(false);
  });
});
