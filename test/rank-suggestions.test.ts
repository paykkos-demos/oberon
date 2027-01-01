import { describe, expect, it } from "bun:test";
import { moveEdit } from "../src/editor/apply-suggestion";
import { rankSuggestions } from "../src/editor/rank-suggestions";
import { placeAtWord, rowTexts } from "../src/editor/suggestion-layout";
import { isSuggestKey, listCommandForKey } from "../src/editor/suggestion-keys";
import { opensSuggestions } from "../src/editor/suggestion-session";
import { wordStart, type Suggestion } from "../src/language/suggestion";
import { suggestWords } from "../src/language/word-suggestions";

const entry = (label: string, sortText = "11", more: Partial<Suggestion> = {}): Suggestion => ({
  label, kind: "variable", insertText: label, from: 0, filterText: label, sortText, ...more,
});
const ranked = (typed: string, ...items: Suggestion[]) => rankSuggestions(items, typed, typed.length).map(({ label }) => label);

describe("rankSuggestions", () => {
  it("puts the same word first, then its beginnings, then later words of the name", () => {
    const names = ["rename", "myName", "Names", "nameless", "name"].map((name) => entry(name));
    expect(ranked("name", ...names)).toEqual(["name", "nameless", "Names", "myName"]);
  });

  it("finds the parts of a name, but not letters in the middle of its words", () => {
    expect(ranked("gba", entry("getBoundsAt"), entry("globalThis"))).toEqual(["getBoundsAt"]);
    expect(ranked("getat", entry("getBoundsAt"))).toEqual(["getBoundsAt"]);
    expect(ranked("gren", entry("GPURender"), entry("GPUTexture"))).toEqual(["GPURender"]);
    expect(ranked("xyz", entry("getBoundsAt"))).toEqual([]);
  });

  it("keeps the order of the server for equal matches", () => {
    expect(ranked("us", entry("usable", "16"), entry("users", "11"))).toEqual(["users", "usable"]);
    expect(ranked("", entry("b"), entry("a"), entry("z", "10"))).toEqual(["z", "a", "b"]);
  });

  it("compares entries that replace more than the word with that text", () => {
    const optional = entry("b", "11", { from: 3, filterText: ".b", insertText: "?.b" });
    expect(rankSuggestions([optional], "o.a.b", 5)).toEqual([optional]);
  });
});

describe("Words and keys", () => {
  it("finds the start of a word", () => {
    expect(wordStart("a.größe", 7)).toBe(2);
    expect(wordStart("foo\nba", 6)).toBe(4);
    expect(wordStart("a-b", 3)).toBe(2);
    expect(wordStart("a-b", 3, true)).toBe(0);
    expect(wordStart("", 0)).toBe(0);
  });

  it("opens by itself at the end of names only", () => {
    expect(opensSuggestions("foo", 3)).toBe(true);
    expect(opensSuggestions("12", 2)).toBe(false);
    expect(opensSuggestions("0xf", 3)).toBe(false);
    expect(opensSuggestions("a b", 2)).toBe(false);
    expect(opensSuggestions("fooo", 3)).toBe(false);
  });

  it("collects words without the one at the caret", () => {
    const labels = (text: string, caret: number, others: string[], language: string) =>
      suggestWords(text, caret, others, language).items.map(({ label }) => label);
    expect(labels("load loa x1", 8, ["other load"], "python")).toEqual(["load", "x1", "other"]);
    expect(labels("main-color col", 14, [], "css")).toEqual(["main-color"]);
    expect(labels("main-color col", 14, [], "python")).toEqual(["main", "color"]);
  });

  it("knows the keys of VS Code", () => {
    const key = (name: string, held: object = {}) => ({ name, ctrl: false, shift: false, meta: false, super: false, ...held });
    expect(isSuggestKey(key("space", { ctrl: true }), false)).toBe(true);
    expect(isSuggestKey(key("space"), false)).toBe(false);
    expect(isSuggestKey(key("i", { ctrl: true }), false)).toBe(true);
    expect(isSuggestKey(key("i", { super: true }), true)).toBe(true);
    expect(isSuggestKey(key("escape", { meta: true }), true)).toBe(true);
    expect(isSuggestKey(key("escape", { meta: true }), false)).toBe(false);
    expect(listCommandForKey(key("return"))).toBe("enter");
    expect(listCommandForKey(key("return", { shift: true }))).toBeNull();
  });
});

describe("Places", () => {
  it("moves an import to where its line is now", () => {
    const old = "import a;\nfoo\nend\n";
    expect(moveEdit({ start: 0, end: 0, text: "x" }, old, "import a;\nfooBar\nend\n")).toMatchObject({ start: 0 });
    expect(moveEdit({ start: 14, end: 14, text: "x" }, old, "import a;\nfooBar\nend\n")).toMatchObject({ start: 17, end: 17 });
    expect(moveEdit({ start: 9, end: 9, text: "x" }, old, "other\nfoo\n")).toBeNull();
  });

  it("puts the list below the word, above it without space, and never outside of the panel", () => {
    const panel = { x: 10, y: 5, width: 40, height: 20 };
    const size = { width: 20, rows: 6 };
    expect(placeAtWord({ x: 15, y: 8 }, panel, size)).toEqual({ top: 3, left: 2, width: 20, height: 8 });
    expect(placeAtWord({ x: 15, y: 20 }, panel, size)).toEqual({ top: 6, left: 2, width: 20, height: 8 });
    expect(placeAtWord({ x: 48, y: 8 }, panel, size)).toMatchObject({ left: 18 });
    expect(placeAtWord({ x: 15, y: 8 }, panel, { width: 90, rows: 40 })).toEqual({ top: 3, left: 0, width: 38, height: 15 });
    expect(placeAtWord({ x: 15, y: 7 }, { ...panel, height: 5 }, size)).toBeNull();
  });

  it("cuts long names and modules", () => {
    expect(rowTexts(entry("name"), 20)).toEqual({ label: "name", hint: "variable" });
    expect(rowTexts(entry("a".repeat(30)), 20).label).toBe(`${"a".repeat(19)}…`);
    expect(rowTexts(entry("name", "16", { importFrom: "./some/long/path/file" }), 20).hint).toBe("…long/path/file");
  });
});
