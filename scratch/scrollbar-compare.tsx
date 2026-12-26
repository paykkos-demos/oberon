/**
 * Headless harness: renders the native <scrollbox> scrollbar (as the file tree
 * draws it) and the custom scrollbar strip (as the code editor draws it) in
 * identical, fixed-width panels, and dumps both frames as text + per-cell color
 * so the two can be compared cell-for-cell.
 *
 * Both axes are exercised: the lines are padded to a fixed 40 columns and the
 * native <scrollbox> is given scrollX + scrollY, so each panel draws both strips
 * and the two can be compared on both axes.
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

// Lines padded to a fixed 40 columns so the native <scrollbox> gains a horizontal
// range and draws a horizontal strip, exactly like the custom panel.
const LINES = Array.from(
  { length: 40 },
  (_, i) => `line ${String(i + 1).padStart(2)} fox`.padEnd(40),
);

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
        scrollX
        scrollY
        flexGrow={1}
        flexShrink={1}
        minHeight={0}
        horizontalScrollbarOptions={{
          showArrows: true,
          arrowOptions: { foregroundColor: arrowColor },
          trackOptions: {
            backgroundColor: trackColor,
            foregroundColor: thumbColor,
          },
        }}
        verticalScrollbarOptions={{
          showArrows: true,
          arrowOptions: { foregroundColor: arrowColor },
          trackOptions: {
            backgroundColor: trackColor,
            foregroundColor: thumbColor,
          },
        }}
      >
        {/* A fixed-width wrapper gives the scrollbox a horizontal range, so it draws
          a horizontal strip just like the custom panel. Without it the lines would
          fit the viewport and the native would show no horizontal bar. */}
        <box width={40} flexShrink={0}>
          {LINES.map((line, i) => (
            <text key={i}>{line}</text>
          ))}
        </box>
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

  // A fake scroll sample: 40 lines × 40 columns, viewport of 27×17, offset 0.
  const scroll = {
    offsetX: 0,
    offsetY: 0,
    width: 27,
    height: 17,
    totalCols: 40,
    totalLines: 40,
  };
  const canScrollX = scroll.totalCols > scroll.width;
  const canScrollY = scroll.totalLines > scroll.height;

  // The per-cell paint model, a line-for-line mirror of the native
  // `sliderThumb` + `paintSlider`. See CodeEditorPanel for the full rationale.
  const trackPaint = (axis: "x" | "y", pos: number, viewSize: number, totalSize: number, h: number): string => {
    if (totalSize <= 0 || h <= 0) return "";
    const trackSize = 2 * h;
    const range = totalSize - viewSize;
    let virtualSize: number;
    if (range <= 0) {
      virtualSize = trackSize;
    } else {
      const viewport = Math.max(1, viewSize);
      const content = range + viewport;
      virtualSize =
        content <= viewport
          ? trackSize
          : Math.max(1, Math.min(Math.floor((trackSize * viewport) / content), trackSize));
    }
    let virtualStart: number;
    if (range <= 0) {
      virtualStart = 0;
    } else {
      const ratio = (pos - 0) / range;
      const offset = ratio * (trackSize - virtualSize);
      const lower = Math.floor(offset);
      virtualStart = offset - lower < 0.5 ? lower : lower + 1;
    }
    const virtualEnd = virtualStart + virtualSize;
    // The native's paint loop only visits the cells the thumb actually spans: its
    // leading edge is the first cell covering the thumb's start, its trailing edge
    // the first cell past the thumb's end. Everything outside that span stays as
    // the background fill — a space — never a half glyph.
    const firstCell = Math.max(0, Math.floor(virtualStart / 2));
    const endCell = Math.min(h, Math.ceil(virtualEnd / 2));
    let out = "";
    for (let i = 0; i < h; i++) {
      if (i < firstCell || i >= endCell) {
        out += " ";
        continue;
      }
      const cellStart = 2 * i;
      const start = Math.max(virtualStart, cellStart);
      const coverage = Math.min(virtualEnd, cellStart + 2) - start;
      if (coverage >= 2) {
        out += "█";
      } else if (axis === "x") {
        out += start === cellStart ? "▌" : "▐";
      } else if (coverage > 0) {
        out += start === cellStart ? "▀" : "▄";
      } else {
        out += " ";
      }
    }
    return out;
  };

  const verticalTrackHeight = scroll.height - 2 + (canScrollX ? 1 : 0);
  const verticalGlyphs =
    canScrollY && verticalTrackHeight > 0
      ? trackPaint("y", scroll.offsetY, scroll.height, scroll.totalLines, verticalTrackHeight)
      : "";

  // The vertical strip is a sibling column, not a child of the content column, so
  // the cell it takes is already gone from the textarea's viewport and scroll.width
  // reads it out — there is nothing to add back here.
  const horizontalTrackWidth = scroll.width - 2;
  const horizontalGlyphs =
    canScrollX && horizontalTrackWidth > 0
      ? trackPaint("x", scroll.offsetX, scroll.width, scroll.totalCols, horizontalTrackWidth)
      : "";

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
          {/* The native <scrollbox> clips its content to the viewport: only the lines
            in view are painted, and the rest are culled. Emulate that here by
            rendering exactly the visible slice, so the two panels show the same
            lines and the comparison is about the strip, not the content. */}
          {LINES.slice(scroll.offsetY, scroll.offsetY + scroll.height).map((line, i) => (
            <text key={i}>{line.slice(scroll.offsetX, scroll.offsetX + scroll.width)}</text>
          ))}
          {/* Horizontal track: the bottom edge of the content column, nested inside
            it, exactly as CodeEditorPanel draws it. The arrows are fixed 1-cell
            hit targets; the per-cell glyphs live between them inside a track-region
            box, so an arrow can never overlap the thumb. */}
          {canScrollX && (
            <box
              flexDirection="row"
              height={1}
              flexShrink={0}
            >
              <text
                fg={arrowColor}
                width={1}
                flexShrink={0}
              >
                ◀
              </text>
              <box
                flexDirection="row"
                flexGrow={1}
                flexShrink={0}
                backgroundColor={trackColor}
              >
                {horizontalGlyphs.split("").map((ch, i) => (
                  <text key={i} fg={thumbColor} width={1} flexShrink={0}>
                    {ch}
                  </text>
                ))}
              </box>
              <text
                fg={arrowColor}
                width={1}
                flexShrink={0}
              >
                ▶
              </text>
            </box>
          )}
        </box>
        {/* Vertical track: the right edge, a sibling of the content column, exactly
          as CodeEditorPanel draws it. The arrows are fixed 1-cell hit targets; the
          per-cell glyphs live between them inside a track-region box. */}
        {canScrollY && (
          <box flexDirection="column" width={1} flexShrink={0}>
            <text
              fg={arrowColor}
              height={1}
              flexShrink={0}
            >
              ▲
            </text>
            <box
              flexDirection="column"
              flexGrow={1}
              flexShrink={0}
              backgroundColor={trackColor}
            >
              {verticalGlyphs.split("").map((ch, i) => (
                <text key={i} fg={thumbColor} height={1} flexShrink={0}>
                  {ch}
                </text>
              ))}
            </box>
            <text
              fg={arrowColor}
              height={1}
              flexShrink={0}
            >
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

  // Per-cell color of the last 3 columns of each panel (where the vertical strip
  // lives) and the bottom 3 rows (where the horizontal strip lives), so the
  // arrow/track/thumb tones can be read directly.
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

  // The horizontal strip lives in the bottom row of each panel (the last row of
  // the grid, since the panel is 20 tall). Dump the last 3 columns of that row.
  console.log("\n=== horizontal strip, bottom row, last 3 cols: native | custom ===");
  const bottomRow = grid.length - 1;
  const nativeH = grid[bottomRow].slice(nativeStart, nativeStart + stripWidth).map(fmt).join(" ");
  const customH = grid[bottomRow].slice(customStart, customStart + stripWidth).map(fmt).join(" ");
  console.log("native: " + nativeH);
  console.log("custom: " + customH);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});