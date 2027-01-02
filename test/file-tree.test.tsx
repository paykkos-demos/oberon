/**
 * Unit tests for the file tree (`FileTree.tsx`), mounted in a headless
 * OpenTUI test renderer with mock entries; nothing touches the disk.
 */
import { afterEach, describe, expect, it } from "bun:test";
import { act } from "react";
import { rgbToHex } from "@opentui/core";
import { createTestRenderer, type TestRendererSetup } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { FileTree } from "../src/file-tree/FileTree";
import { palette } from "../src/shared/theme";

describe("FileTree", () => {
  let setup: TestRendererSetup | null = null;
  let root: ReturnType<typeof createRoot> | null = null;

  afterEach(async () => {
    act(() => root?.unmount());
    await setup?.dispose();
    root = null;
    setup = null;
    globalThis.IS_REACT_ACT_ENVIRONMENT = false;
  });

  interface Cell {
    char: string;
    fg: string;
    bg: string;
  }

  const LONG_NAME = "a-very-long-file-name-that-does-not-fit-in-the-view.ts";

  /**
   * Mount a tree of 60 files, or re-render it with other props. `longName` replaces
   * the name of the fourth file, and the second file is selected.
   */
  async function render(focused: boolean, longName?: string, cursorPath: string | null = null): Promise<void> {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    if (setup === null) {
      setup = await createTestRenderer({ width: 40, height: 20 });
      root = createRoot(setup.renderer);
    }
    const entries = Array.from({ length: 60 }, (_, i) => ({
      name: i === 3 && longName ? longName : `file${i}.txt`,
      path: `/mock/file${i}.txt`,
      isDirectory: false,
      depth: 0,
      ignored: false,
    }));
    const noop = () => {};
    act(() => {
      root!.render(
        <box border width={36} height="100%" backgroundColor={focused ? palette.surfaceFocus : palette.panel}>
          <FileTree
            entries={entries}
            openPaths={new Set()}
            selectedPaths={new Set(["/mock/file1.txt"])}
            cursorPath={cursorPath}
            onEmptyClick={() => {}}
            revealed={null}
            changeOf={() => undefined}
            focused={focused}
            onToggle={noop}
            onOpen={noop}
            onPeek={noop}
            onRowClick={noop}
            onRowContextMenu={noop}
            onSelect={noop}
          />
        </box>,
      );
    });
    await settle();
  }

  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 100));
    await setup!.flush();
  }

  function cells(): Cell[][] {
    return setup!.captureSpans().lines.map((line) =>
      line.spans.flatMap((span) =>
        [...span.text].map((char) => ({
          char,
          fg: rgbToHex(span.fg).toLowerCase(),
          bg: rgbToHex(span.bg).toLowerCase(),
        })),
      ),
    );
  }

  /** The scrollbar's column, and the rows of its two arrows. */
  function bar(): { x: number; top: number; bottom: number } {
    const rows = cells();
    const top = rows.findIndex((row) => row.some(({ char }) => char === "▲"));
    const bottom = rows.findIndex((row) => row.some(({ char }) => char === "▼"));
    expect(top).toBeGreaterThanOrEqual(0);
    return { x: rows[top].findIndex(({ char }) => char === "▲"), top, bottom };
  }

  it("keeps the scrollbar thumb visible with and without focus", async () => {
    await render(true);
    const { x, top } = bar();
    expect(cells()[top + 1][x]).toEqual({ char: "█", fg: palette.accent, bg: palette.track });
    await render(false);
    expect(cells()[top + 1][x]).toEqual({ char: "█", fg: palette.textDim, bg: palette.track });
  });

  it("lets each scrollbar reach both ends of the panel, and only the horizontal one touches the frame below", async () => {
    await render(true, LONG_NAME);
    const rows = cells().map((row) => row.map(({ char }) => char));
    const { x, top, bottom } = bar();
    const y = rows.findIndex((row) => row.includes("◀"));
    const [left, right] = [rows[y].indexOf("◀"), rows[y].indexOf("▶")];
    // The frame around the tree is in row 0, its left side in column 0.
    expect([top, left]).toEqual([1, 1]);
    expect([rows[top - 1][x], rows[y + 1][right]]).toEqual(["─", "─"]);
    expect([bottom + 1, right + 1]).toEqual([y, x]);
    expect(rows[y][x]).toBe(" ");
  });

  it("highlights the scrollbar part under the pointer, focused or not", async () => {
    for (const focused of [true, false]) {
      await render(focused);
      const { x, top, bottom } = bar();
      const column = () => [top, top + 1, bottom].map((y) => cells()[y][x]);
      const idle = column();
      const hoverAt = async (toX: number, toY: number) => {
        await setup!.mockMouse.moveTo(toX, toY);
        await settle();
        return column();
      };
      for (const [i, y] of [top, top + 1, bottom].entries()) {
        const expected = idle.map((cell, n) => (n === i ? { ...cell, fg: palette.highlight } : cell));
        expect(await hoverAt(x, y)).toEqual(expected);
      }
      // The bare track is not a handle, and neither is a row.
      expect(await hoverAt(x, bottom - 1)).toEqual(idle);
      await hoverAt(x, top);
      expect(await hoverAt(5, 5)).toEqual(idle);
    }
  });

  it("keeps the thumb highlighted while it is dragged", async () => {
    await render(true);
    const { x, top, bottom } = bar();
    const thumbTone = () => cells().slice(top + 1, bottom).map((row) => row[x]).find(({ char }) => char === "█")?.fg;
    await setup!.mockMouse.pressDown(x, top + 1);
    await setup!.mockMouse.emitMouseEvent("drag", 5, top + 6);
    await settle();
    expect(cells()[top + 1][x].char).toBe(" ");
    expect(thumbTone()).toBe(palette.highlight);
    await setup!.mockMouse.release(5, top + 6);
    await settle();
    expect(thumbTone()).toBe(palette.accent);
  });

  describe("horizontal scrolling", () => {
    const text = (y: number) => cells()[y].map(({ char }) => char).join("");
    const rowOf = (part: string) => cells().findIndex((_, y) => text(y).includes(part));
    const wheel = async (direction: "left" | "right", times: number) => {
      for (let i = 0; i < times; i++) await setup!.mockMouse.scroll(8, 6, direction);
      await settle();
    };

    /** The bar's row, and the columns of its two arrows. */
    function horizontalBar(): { y: number; left: number; right: number } {
      const y = rowOf("◀");
      expect(y).toBeGreaterThanOrEqual(0);
      return { y, left: text(y).indexOf("◀"), right: text(y).indexOf("▶") };
    }

    it("shows no bar when every name fits", async () => {
      await render(true);
      expect(rowOf("◀")).toBe(-1);
    });

    it("takes the last row above the frame, which else belongs to the names and the vertical bar", async () => {
      await render(true);
      const last = bar().bottom;
      expect(text(last + 1)).toMatch(/^└─+┘/);
      expect(text(last)).toContain(`file${last - 1}.txt`);
      await render(true, LONG_NAME);
      expect(horizontalBar().y).toBe(last);
      expect(bar().bottom).toBe(last - 1);
      expect(text(last - 1)).toContain(`file${last - 2}.txt`);
      await render(true);
      expect(bar().bottom).toBe(last);
    });

    it("cuts no name short and reaches its end", async () => {
      for (const name of [LONG_NAME, "日本語のとても長いファイル名はここまで続きます-end.ts"]) {
        await render(true, name);
        expect(setup!.captureCharFrame()).not.toContain("…");
        await wheel("right", 100);
        expect(rowOf(name.slice(-6))).toBeGreaterThan(0);
        await wheel("left", 100);
        expect(rowOf(name.slice(0, 5))).toBeGreaterThan(0);
      }
    });

    it("paints the selection across the row at any position", async () => {
      await render(true, LONG_NAME);
      const { x } = bar();
      await wheel("right", 100);
      // Row 2 is the second file. The frame and an empty cell are left of it, an empty cell and the bar right.
      expect(cells()[2].slice(2, x - 1).every(({ bg }) => bg === palette.surfaceSelected)).toBe(true);
      await act(() => setup!.mockMouse.moveTo(5, 1));
      await settle();
      expect(cells()[1].slice(2, x - 1).every(({ bg }) => bg === palette.surfaceHover)).toBe(true);
    });

    it("keeps the sideways position when the cursor moves", async () => {
      await render(true, LONG_NAME);
      await wheel("right", 4);
      const scrolled = text(rowOf("very"));
      await render(true, LONG_NAME, "/mock/file40.txt");
      expect(rowOf("very")).toBe(-1);
      await render(true, LONG_NAME, "/mock/file0.txt");
      expect(text(rowOf("very")).slice(0, 30)).toBe(scrolled.slice(0, 30));
    });

    it("draws a slim bar with the editor's colors", async () => {
      for (const focused of [true, false]) {
        await render(focused, LONG_NAME);
        const { y, left, right } = horizontalBar();
        const track = cells()[y].slice(left + 1, right);
        expect(track.map(({ char }) => char).join("")).toBe(` ${"▄".repeat(track.length - 2)} `);
        const surface = focused ? palette.surfaceFocus : palette.panel;
        expect(track.every(({ bg }) => bg === surface)).toBe(true);
        expect(track[1].fg).toBe(focused ? palette.accent : palette.textDim);
        expect(track.at(-2)!.fg).toBe(palette.track);
      }
    });

    it("highlights the part under the pointer, and the thumb while dragged", async () => {
      await render(true, LONG_NAME);
      const { y, left, right } = horizontalBar();
      const tones = () => [left, left + 2, right].map((x) => cells()[y][x].fg);
      const idle = tones();
      for (const [i, x] of [left, left + 2, right].entries()) {
        await setup!.mockMouse.moveTo(x, y);
        await settle();
        expect(tones()).toEqual(idle.map((tone, n) => (n === i ? palette.highlight : tone)));
      }
      await setup!.mockMouse.moveTo(right - 2, y);
      await settle();
      expect(tones()).toEqual(idle);

      const thumb = () =>
        cells()[y].slice(left + 1, right).flatMap(({ fg }, i) => (fg === palette.highlight ? [i] : []));
      await setup!.mockMouse.pressDown(left + 2, y);
      await setup!.mockMouse.emitMouseEvent("drag", right - 1, 5);
      await settle();
      expect(thumb().at(-1)).toBe(right - left - 3);
      expect(rowOf(LONG_NAME.slice(-6))).toBeGreaterThan(0);
      await setup!.mockMouse.release(right - 1, 5);
      await settle();
      expect(thumb()).toEqual([]);
    });
  });
});
