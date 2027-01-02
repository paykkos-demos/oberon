import { describe, expect, it } from "bun:test";
import { intoRows, shortTabName } from "../src/editor/tab-rows";
import { isOnThumb, partColor, thumbSpan } from "../src/shared/scroll-bar";
import { palette } from "../src/shared/theme";

describe("thumbSpan", () => {
  it("covers the visible share, in half cells", () => {
    expect(thumbSpan(10, 25, 75, 0)).toEqual({ start: 0, size: 5 });
  });

  it("touches both ends at the first and last position", () => {
    const { start, size } = thumbSpan(10, 25, 75, 75);
    expect(start + size).toBe(20);
  });

  it("fills the track when everything fits, and never disappears", () => {
    expect(thumbSpan(10, 50, 0, 0)).toEqual({ start: 0, size: 20 });
    expect(thumbSpan(10, 5, 1_000_000, 0).size).toBe(1);
  });

  it("counts a half covered cell as part of the thumb", () => {
    const span = { start: 3, size: 2 };
    expect([0, 1, 2, 3].map((cell) => isOnThumb(cell, span))).toEqual([false, true, true, false]);
  });
});

describe("partColor", () => {
  it("highlights only the hovered part, focused or not", () => {
    for (const focused of [true, false]) expect(partColor("thumb", "thumb", focused)).toBe(palette.highlight);
    expect(partColor("start", "thumb", true)).toBe(palette.accent);
    expect(partColor("start", null, false)).toBe(palette.textDim);
  });
});

describe("tab rows", () => {
  const tabs = (...names: string[]) => names.map((name) => ({ path: `/${name}`, name }));
  const names = (rows: { name: string }[][]) => rows.map((row) => row.map((tab) => tab.name));

  it("starts a new row when a tab does not fit, and keeps the order", () => {
    expect(names(intoRows(tabs("a", "b", "c"), 22))).toEqual([["a", "b"], ["c"]]);
    expect(names(intoRows(tabs("a", "b", "c"), 33))).toEqual([["a", "b", "c"]]);
  });

  it("gives a tab wider than the panel its own row", () => {
    expect(names(intoRows(tabs("a", "a-long-name.ts", "b"), 12))).toEqual([["a"], ["a-long-name.ts"], ["b"]]);
    expect(intoRows([], 12)).toEqual([]);
  });

  it("shortens names over 24 characters", () => {
    expect(shortTabName("x".repeat(24))).toBe("x".repeat(24));
    expect(shortTabName("x".repeat(25))).toBe(`${"x".repeat(23)}…`);
  });
});
