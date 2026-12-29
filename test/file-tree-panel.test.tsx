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

  it("keeps the scrollbar thumb visible with and without focus", async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const mounted = await createTestRenderer({ width: 40, height: 20 });
    setup = mounted;
    const mountedRoot = createRoot(mounted.renderer);
    root = mountedRoot;
    const entries = Array.from({ length: 60 }, (_, i) => ({
      name: `file${i}.txt`,
      path: `/mock/file${i}.txt`,
      isDirectory: false,
      depth: 0,
      ignored: false,
    }));
    const noop = () => {};

    /** The cell under the up arrow: the thumb's first cell, as the tree is at the top. */
    async function thumbCell(focused: boolean): Promise<{ char: string; fg: string; bg: string }> {
      act(() => {
        mountedRoot.render(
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
      await new Promise((resolve) => setTimeout(resolve, 100));
      await mounted.flush();
      const rows = mounted.captureSpans().lines.map((line) =>
        line.spans.flatMap((span) =>
          [...span.text].map((char) => ({
            char,
            fg: rgbToHex(span.fg).toLowerCase(),
            bg: rgbToHex(span.bg).toLowerCase(),
          })),
        ),
      );
      const y = rows.findIndex((row) => row.some(({ char }) => char === "▲"));
      expect(y).toBeGreaterThanOrEqual(0);
      return rows[y + 1]![rows[y]!.findIndex(({ char }) => char === "▲")]!;
    }

    expect(await thumbCell(true)).toEqual({ char: "█", fg: palette.accent, bg: palette.muted });
    expect(await thumbCell(false)).toEqual({ char: "█", fg: palette.textDim, bg: palette.muted });
  });
});
