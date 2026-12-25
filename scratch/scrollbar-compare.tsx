/**
 * Headless harness: renders the native <scrollbox> scrollbar (as the file tree
 * draws it) and the custom scrollbar strip (as the code editor draws it) in
 * identical, fixed-width panels, and dumps both frames as text + per-cell color
 * so the two can be compared cell-for-cell.
 *
 * Lines are deliberately short so nothing wraps and both panels stay the same
 * width; every panel gets an explicit width/height so the layout can't be
 * distorted by content.
 */
import React from "react";
import { testRender } from "@opentui/react/test-utils";

const palette = {
  muted: "#565f89",
  accent: "#7aa2f7",
  textDim: "#a9b1d6",
  text: "#c0caf5",
  panel: "#1a1b26",
  surfaceFocus: "#1f2335",
  highlight: "#7aa2f7",
  borderDim: "#3b4261",
} as const;

// Short, fixed-width lines so nothing wraps inside either panel.
const LINES = Array.from({ length: 40 }, (_, i) => `line ${String(i + 1).padStart(2)} fox`);

const PANEL_W = 30;
const PANEL_H = 20;

function NativePanel({ focused }: { focused: boolean }) {
  const trackColor = palette.muted;
  const thumbColor = focused ? palette.accent : palette.muted;
  const arrowColor = focused ? palette.accent : palette.textDim;
  return (
    <box
      border
      borderStyle="rounded"
      borderColor={focused ? palette.highlight : palette.borderDim}
      title=" native "
      titleColor={focused ? palette.text : palette.textDim}
      titleAlignment="center"
      backgroundColor={focused ? palette.surfaceFocus : palette.panel}
      flexDirection="column"
      width={PANEL_W}
      height={PANEL_H}
      flexShrink={0}
    >
      <scrollbox
        scrollY
        flexGrow={1}
        flexShrink={1}
        minHeight={0}
        verticalScrollbarOptions={{
          showArrows: true,
          arrowOptions: { foregroundColor: arrowColor },
          trackOptions: {
            backgroundColor: trackColor,
            foregroundColor: thumbColor,
          },
        }}
      >
        {LINES.map((line, i) => (
          <text key={i}>{line}</text>
        ))}
      </scrollbox>
    </box>
  );
}

// The custom strip, replicated exactly as CodeEditorPanel draws it, with the
// same scroll sample the panel would read from the textarea.
function CustomPanel({ focused }: { focused: boolean }) {
  const trackColor = palette.muted;
  const thumbColor = focused ? palette.accent : palette.muted;
  const arrowColor = focused ? palette.accent : palette.textDim;

  // A fake scroll sample: 40 lines, viewport of 18, offset 0.
  const scroll = {
    offsetX: 0,
    offsetY: 0,
    width: 28,
    height: 18,
    totalCols: 28,
    totalLines: 40,
  };
  const canScrollX = scroll.totalCols > scroll.width;
  const canScrollY = scroll.totalLines > scroll.height;

  return (
    <box
      border
      borderStyle="rounded"
      borderColor={focused ? palette.highlight : palette.borderDim}
      title=" custom "
      titleColor={focused ? palette.text : palette.textDim}
      titleAlignment="center"
      backgroundColor={focused ? palette.surfaceFocus : palette.panel}
      flexDirection="column"
      width={PANEL_W}
      height={PANEL_H}
      flexShrink={0}
    >
      <box flexDirection="row" flexGrow={1} flexShrink={1} minHeight={0}>
        <box flexDirection="column" flexGrow={1} flexShrink={1} minHeight={0}>
          {LINES.map((line, i) => (
            <text key={i}>{line}</text>
          ))}
        </box>
        {canScrollX && (
          <box flexDirection="row" height={1} flexShrink={0}>
            <text fg={arrowColor} width={1} flexShrink={0}>
              ◀
            </text>
            <box
              flexDirection="row"
              flexGrow={1}
              flexShrink={0}
              backgroundColor={trackColor}
            >
              <box flexGrow={scroll.offsetX} flexShrink={0} />
              <box
                flexGrow={Math.max(0, scroll.width)}
                flexShrink={0}
                minWidth={scroll.width > 0 ? 1 : 0}
                backgroundColor={thumbColor}
              />
              <box flexGrow={Math.max(0, scroll.totalCols - scroll.offsetX - scroll.width)} flexShrink={0} />
            </box>
            <text fg={arrowColor} width={1} flexShrink={0}>
              ▶
            </text>
          </box>
        )}
        {canScrollY && (
          <box flexDirection="column" width={1} flexShrink={0}>
            <text fg={arrowColor} height={1} flexShrink={0}>
              ▲
            </text>
            <box
              flexDirection="column"
              flexGrow={1}
              flexShrink={0}
              backgroundColor={trackColor}
            >
              <box flexGrow={scroll.offsetY} flexShrink={0} />
              <box
                flexGrow={Math.max(0, scroll.height)}
                flexShrink={0}
                minHeight={scroll.height > 0 ? 1 : 0}
                backgroundColor={thumbColor}
              />
              <box flexGrow={Math.max(0, scroll.totalLines - scroll.offsetY - scroll.height)} flexShrink={0} />
            </box>
            <text fg={arrowColor} height={1} flexShrink={0}>
              ▼
            </text>
          </box>
        )}
      </box>
    </box>
  );
}

interface Cell {
  ch: string;
  fg: string;
  bg: string;
}

function rgb(c: { r: number; g: number; b: number } | undefined): string {
  if (!c) return "----";
  const h = (v: number) => Math.round(v * 255).toString(16).padStart(2, "0");
  return `${h(c.r)}${h(c.g)}${h(c.b)}`;
}

async function main() {
  const { captureCharFrame, captureSpans, flush } = await testRender(
    React.createElement(
      "box",
      { flexDirection: "row", width: PANEL_W * 2 + 1, height: PANEL_H },
      React.createElement(NativePanel, { focused: true }),
      React.createElement("box", { width: 1 }),
      React.createElement(CustomPanel, { focused: true }),
    ),
    { width: PANEL_W * 2 + 1, height: PANEL_H, useKittyKeyboard: false, rootDir: import.meta.dir },
  );
  await flush();

  const frame = captureCharFrame();
  console.log("=== character frames (native | gap | custom) ===");
  frame
    .split("\n")
    .forEach((r, i) => {
      console.log(String(i).padStart(2) + ": " + r.replace(/\s+$/, ""));
    });

  // Per-cell color of the last 3 columns of each panel (where the vertical
  // strip lives), so the arrow/track/thumb tones can be read directly.
  const spans = captureSpans();
  const stripWidth = 3;
  const nativeStart = PANEL_W - stripWidth;
  const customStart = PANEL_W + 1 + PANEL_W - stripWidth;

  const grid: Cell[][] = spans.lines.map((line) => {
    const cells: Cell[] = [];
    for (const s of line.spans) {
      const fg = rgb(s.fg);
      const bg = rgb(s.bg);
      for (const ch of s.text) cells.push({ ch, fg, bg });
    }
    // Pad to the full rendered width in case spans under-report.
    while (cells.length < PANEL_W * 2 + 1) cells.push({ ch: " ", fg: "----", bg: "----" });
    return cells;
  });

  const fmt = (c: Cell) => (c.ch === " " ? "␠" : c.ch) + `[${c.fg.slice(0, 2)}${c.bg.slice(0, 2)}]`;
  console.log("\n=== vertical strip, last 3 cols: native | custom (fg/bg hex prefix) ===");
  for (let y = 0; y < grid.length; y++) {
    const native = grid[y].slice(nativeStart, nativeStart + stripWidth).map(fmt).join(" ");
    const custom = grid[y].slice(customStart, customStart + stripWidth).map(fmt).join(" ");
    console.log(String(y).padStart(2) + ": " + native + "  |  " + custom);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
