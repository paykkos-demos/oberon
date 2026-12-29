/**
 * Unit tests for the file tree panel (`FileTreePanel.tsx`), mounted in a headless
 * OpenTUI test renderer with mock entries; nothing touches the disk.
 */
import { afterEach, describe, expect, it } from "bun:test";
import { act } from "react";
import { rgbToHex } from "@opentui/core";
import { createTestRenderer, type TestRendererSetup } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { FileTreePanel } from "../src/components/ui-elements/FileTreePanel";
import { palette } from "../src/theme";

describe("FileTreePanel", () => {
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

  /** Mount a tree of 60 files, or re-render it with another focus state. */
  async function render(focused: boolean): Promise<void> {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    if (setup === null) {
      setup = await createTestRenderer({ width: 40, height: 20 });
      root = createRoot(setup.renderer);
    }
    const entries = Array.from({ length: 60 }, (_, i) => ({
      name: `file${i}.txt`,
      path: `/mock/file${i}.txt`,
      isDirectory: false,
      depth: 0,
      ignored: false,
    }));
    const noop = () => {};
    act(() => {
      root!.render(
        <box width="100%" height="100%" flexDirection="row">
          <FileTreePanel
            entries={entries}
            openPaths={new Set()}
            selectedPaths={new Set()}
            cursorPath={null}
            width={36}
            focused={focused}
            onToggle={noop}
            onOpen={noop}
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
    return { x: rows[top]!.findIndex(({ char }) => char === "▲"), top, bottom };
  }

  it("keeps the scrollbar thumb visible with and without focus", async () => {
    await render(true);
    const { x, top } = bar();
    expect(cells()[top + 1]![x]).toEqual({ char: "█", fg: palette.accent, bg: palette.muted });
    await render(false);
    expect(cells()[top + 1]![x]).toEqual({ char: "█", fg: palette.textDim, bg: palette.muted });
  });

  it("highlights the scrollbar part under the pointer, focused or not", async () => {
    for (const focused of [true, false]) {
      await render(focused);
      const { x, top, bottom } = bar();
      const column = () => [top, top + 1, bottom].map((y) => cells()[y]![x]!);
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
    const thumbTone = () => cells().slice(top + 1, bottom).map((row) => row[x]!).find(({ char }) => char === "█")?.fg;
    await setup!.mockMouse.pressDown(x, top + 1);
    await setup!.mockMouse.emitMouseEvent("drag", 5, top + 6);
    await settle();
    expect(cells()[top + 1]![x]!.char).toBe(" ");
    expect(thumbTone()).toBe(palette.highlight);
    await setup!.mockMouse.release(5, top + 6);
    await settle();
    expect(thumbTone()).toBe(palette.accent);
  });
});
