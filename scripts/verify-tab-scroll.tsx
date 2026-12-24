/**
 * Per-tab scroll-persistence verification harness.
 *
 * The feature: a tab's scroll position travels with it. Leaving a tab, the panel
 * writes the offset the tab was left at back to the store; entering a tab, it reads
 * that offset back and applies it, so switching back to a tab returns to exactly
 * where it was left.
 *
 * This harness renders CodeEditorPanel directly with two tabs whose content carries
 * distinctive per-line markers, drives a tab switch, and asserts two things:
 *
 *   - Save on leave: when the panel leaves a tab, it calls onScrollOffset with that
 *     tab's path and the offset the tab is actually showing (read from the textarea's
 *     live viewport), before its content is replaced.
 *   - Restore on entry: when the panel enters a tab, it applies that tab's saved
 *     offset, so the visible text reflects where the tab was left.
 *
 * The saved offsets are controlled through the scrollOffsets prop and the result is
 * observed through the onScrollOffset callback and the captured frame, so the harness
 * never needs to reach the textarea's internal renderable.
 *
 * Each tab's line `i` is tagged with a unique marker (`A000`, `A001`, … / `B000`,
 * `B001`, …) and the content is tall enough that the saved offsets sit well inside the
 * scroll range, so a restore is never silently clamped. The assertions are positional:
 * they check that the marker of the line the offset should land on is the first one in
 * the window, and that the lines above it have scrolled out of view.
 */
import { createTestRenderer } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { CodeEditorPanel } from "../src/components/ui-elements/CodeEditorPanel";
import type { EditorTab, ScrollOffset } from "../src/store/editor";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
}

const WIDTH = 80;
const HEIGHT = 30;
// Enough lines that the saved offsets below (5 and 12) sit well inside the scroll
// range for the ~27-row content area, so a restore is never clamped.
const NUM_LINES = 60;

/**
 * A tab's line `i` is tagged with a unique marker so its presence in the frame is
 * unambiguous: tab "A" line 5 renders the text "A005", tab "B" line 12 renders "B012".
 * The marker is short enough to never be truncated by the visible width.
 */
function lineText(tab: "A" | "B", i: number): string {
  return `${tab}${String(i).padStart(3, "0")}`;
}

function makeTabs(): EditorTab[] {
  const aLines: string[] = [];
  const bLines: string[] = [];
  for (let i = 0; i < NUM_LINES; i++) {
    aLines.push(lineText("A", i));
    bLines.push(lineText("B", i));
  }
  return [
    { path: "/tab/a.ts", name: "a.ts", content: aLines.join("\n"), filetype: "typescript" },
    { path: "/tab/b.ts", name: "b.ts", content: bLines.join("\n"), filetype: "typescript" },
  ];
}

interface Recorded {
  path: string;
  offset: ScrollOffset;
}

async function main() {
  const setup = await createTestRenderer({ width: WIDTH, height: HEIGHT });
  const { renderOnce, waitForVisualIdle, captureCharFrame, dispose } = setup;
  const root = createRoot(setup.renderer);

  const tabs = makeTabs();

  // Tab A is left at offset y=5, tab B at offset y=12. Both sit well inside the
  // scroll range (60 lines in a ~27-row window), so neither restore is clamped.
  const scrollOffsets: Record<string, ScrollOffset> = {
    "/tab/a.ts": { x: 0, y: 5 },
    "/tab/b.ts": { x: 0, y: 12 },
  };

  const calls: Recorded[] = [];
  const onScrollOffset = (path: string, offset: ScrollOffset) => {
    calls.push({ path, offset: { x: offset.x, y: offset.y } });
  };

  // Let the highlighter, the load effect, and the animation ticks all land before
  // reading the frame, the same way the existing verify scripts do.
  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      await renderOnce();
      await waitForVisualIdle();
      await sleep(60);
    }
  };

  const frameText = async (): Promise<string> => {
    await settle();
    return captureCharFrame();
  };

  const render = (activePath: string | null) =>
    root.render(
      <CodeEditorPanel
        focused
        tabs={tabs}
        activePath={activePath}
        scrollOffsets={scrollOffsets}
        onActivate={() => {}}
        onClose={() => {}}
        onContent={() => {}}
        onScrollOffset={onScrollOffset}
        onSelect={() => {}}
      />,
    );

  // ── Step 1: open on tab B, which is left at offset y=12. Its first visible line is
  // line 12 (B012); lines 0..11 have scrolled above the window. ──
  calls.length = 0;
  render("/tab/b.ts");
  let frame = await frameText();
  check("tab B restores its saved offset: line 12 (B012) is the first in view", frame.includes(lineText("B", 12)));
  check("tab B restores its saved offset: line 0 has scrolled out (B000 absent)", !frame.includes(lineText("B", 0)));
  check("tab B restores its saved offset: line 4 has scrolled out (B004 absent)", !frame.includes(lineText("B", 4)));
  check("tab B restores its saved offset: line 13 is in view (B013 on screen)", frame.includes(lineText("B", 13)));

  // ── Step 2: switch to tab A. Leaving B writes B's offset (y=12); entering A restores
  // its saved offset (y=5), so A's line 5 is the first in view and lines 0..4 scroll out. ──
  calls.length = 0;
  render("/tab/a.ts");
  frame = await frameText();
  check(
    "leaving tab B writes its offset back (onScrollOffset called for B at y=12)",
    calls.some((c) => c.path === "/tab/b.ts" && c.offset.y === 12 && c.offset.x === 0),
    `calls: ${JSON.stringify(calls)}`,
  );
  check("entering tab A restores its saved offset: line 5 (A005) is the first in view", frame.includes(lineText("A", 5)));
  check("entering tab A restores its saved offset: line 0 has scrolled out (A000 absent)", !frame.includes(lineText("A", 0)));
  check("entering tab A restores its saved offset: line 4 has scrolled out (A004 absent)", !frame.includes(lineText("A", 4)));
  check("entering tab A restores its saved offset: line 17 is in view (A017 on screen)", frame.includes(lineText("A", 17)));

  // ── Step 3: switch back to tab B. Leaving A — now sitting at offset y=5 — writes that
  // offset back, and entering B restores its saved offset (y=12). ──
  calls.length = 0;
  render("/tab/b.ts");
  frame = await frameText();
  check(
    "leaving tab A writes its offset back (onScrollOffset called for A at y=5)",
    calls.some((c) => c.path === "/tab/a.ts" && c.offset.y === 5 && c.offset.x === 0),
    `calls: ${JSON.stringify(calls)}`,
  );
  check("entering tab B restores its offset: line 12 (B012) is in view again", frame.includes(lineText("B", 12)));
  check("entering tab B restores its offset: A's content is gone (A005 absent)", !frame.includes(lineText("A", 5)));

  await dispose();

  if (failures > 0) {
    console.error(`\n${failures} assertion(s) failed`);
    process.exit(1);
  }
  console.log("\nall per-tab scroll-persistence assertions passed");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});