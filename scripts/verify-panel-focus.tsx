/**
 * Focus-color verification harness for the code-tree view.
 *
 * Renders CodeTreeView directly (bypassing the welcome screen), drives the
 * focus transitions with synthetic mouse clicks, and asserts the rendered
 * colors of both panels in each state:
 *
 *   - title text: bright when focused, dim when unfocused
 *   - panel bg:   raised surface when focused, flat when unfocused
 *   - border:     highlight when focused, dim when unfocused
 *
 * Both panels draw the same border glyphs, so every border assertion is
 * positional: it reads the color of the glyph at a known terminal column that
 * belongs to a known panel (the tree owns columns 0–31, the editor columns
 * 33–79 at this harness's terminal width).
 */
import { createTestRenderer, createMockMouse } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { CodeTreeView } from "../src/components/views/CodeTreeView";
import { palette } from "../src/theme";

interface Span {
  text: string;
  width: number;
  fg: { toInts(): number[] };
  bg: { toInts(): number[] };
}
interface Frame {
  lines: { spans: Span[] }[];
}

/**
 * The panel geometry at this harness's terminal width: the tree panel is a
 * fixed 32 columns wide, then a 1-column gap, then the editor takes the rest.
 */
const PANELS = {
  tree: { title: "file tree", left: 0, right: 31 },
  editor: { title: "code editor", left: 33, right: 79 },
} as const;

type Panel = (typeof PANELS)[keyof typeof PANELS];

/** The colors one panel's roles take in a given focus state. */
function focusColors(focused: boolean) {
  return {
    border: focused ? palette.highlight : palette.borderDim,
    title: focused ? palette.text : palette.textDim,
    bg: focused ? palette.surfaceFocus : palette.panel,
  };
}

function hex(color: { toInts(): number[] }): string {
  const [r, g, b] = color.toInts();
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/** The span covering terminal column `x` on row `y`. */
function spanAt(frame: Frame, y: number, x: number): Span {
  const line = frame.lines[y];
  if (!line) throw new Error(`row ${y} is missing from the captured frame`);
  let col = 0;
  for (const span of line.spans) {
    if (x >= col && x < col + span.width) return span;
    col += span.width;
  }
  throw new Error(`no span covers column ${x} of row ${y}`);
}

/** The first span whose text contains `needle`. */
function spanWith(frame: Frame, needle: string): Span {
  for (const line of frame.lines) {
    for (const span of line.spans) {
      if (span.text.includes(needle)) return span;
    }
  }
  throw new Error(`no span contains ${JSON.stringify(needle)}`);
}

let failures = 0;
function expect(label: string, actual: string, wanted: string) {
  const ok = actual.toLowerCase() === wanted.toLowerCase();
  if (!ok) failures++;
  console.log(
    `  ${ok ? "PASS" : "FAIL"}  ${label}: ${actual}${ok ? "" : ` (want ${wanted})`}`,
  );
}

/**
 * Asserts one panel's rendered colors for one focus state: the title's fg and
 * the panel's bg (read from the title row), and the border color at the
 * panel's left and right columns on both the title row (corners) and the
 * first content row (vertical bars).
 */
function assertPanel(frame: Frame, panel: Panel, focused: boolean) {
  const want = focusColors(focused);
  const state = focused ? "focused" : "unfocused";

  const titleSpan = spanWith(frame, panel.title);
  expect(`${panel.title} title fg (${state})`, hex(titleSpan.fg), want.title);
  expect(`${panel.title} title bg (${state})`, hex(titleSpan.bg), want.bg);

  // Border glyphs: the title row's corners and the first content row's bars.
  for (const [row, role] of [
    [0, "corner"],
    [1, "bar"],
  ] as const) {
    expect(
      `${panel.title} ${role} fg @col ${panel.left} (${state})`,
      hex(spanAt(frame, row, panel.left).fg),
      want.border,
    );
    expect(
      `${panel.title} ${role} fg @col ${panel.right} (${state})`,
      hex(spanAt(frame, row, panel.right).fg),
      want.border,
    );
  }
}

async function main() {
  const setup = await createTestRenderer({ width: 80, height: 24 });
  const { renderer, renderOnce, waitForVisualIdle, captureSpans, dispose } =
    setup;
  const mouse = createMockMouse(renderer);

  const root = createRoot(renderer);
  root.render(<CodeTreeView />);

  await renderOnce();
  await waitForVisualIdle();

  console.log("=== state 1: tree focused by default ===");
  {
    const frame: Frame = captureSpans();
    assertPanel(frame, PANELS.tree, true);
    assertPanel(frame, PANELS.editor, false);
  }

  // Click the editor panel (right side) to give it focus.
  await mouse.click(50, 5);
  await waitForVisualIdle();

  console.log("=== state 2: editor clicked → editor focused ===");
  {
    const frame: Frame = captureSpans();
    assertPanel(frame, PANELS.tree, false);
    assertPanel(frame, PANELS.editor, true);
  }

  // Click the tree panel (left side) to give it focus back.
  await mouse.click(10, 5);
  await waitForVisualIdle();

  console.log("=== state 3: tree clicked → tree focused ===");
  {
    const frame: Frame = captureSpans();
    assertPanel(frame, PANELS.tree, true);
    assertPanel(frame, PANELS.editor, false);
  }

  await dispose();

  if (failures > 0) {
    console.error(`\n${failures} assertion(s) failed`);
    process.exit(1);
  }
  console.log("\nall panel-focus color assertions passed");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
