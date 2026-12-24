/**
 * Per-tab highlight-cache verification harness.
 *
 * The feature: the spans a tab was painted with travel with it. Every paint caches
 * them under the tab's path, and a tab that is re-entered has its spans restored
 * synchronously, before the next frame is drawn. A tab switch therefore never shows
 * a window of unhighlighted text while the debounce waits.
 *
 * This harness renders CodeEditorPanel directly with two tabs whose content carries
 * distinctive, known syntax colors, and it asserts the core claim of the feature:
 *
 *   On the very first frame after a tab switch, the incoming tab is already painted
 *   with its syntax colors — restored from the per-tab cache — and not with plain,
 *   unhighlighted text.
 *
 * Why this is the load-bearing assertion
 *
 * Without the cache, the first frame after a switch is unhighlighted: the new tab's
 * text is loaded, but the debounced re-tokenize (150ms) has not fired yet, so every
 * token is drawn in the single default text color. That unhighlighted frame is
 * perfectly "stable" (two consecutive captures agree), so a stability wait can settle
 * on it. The only reliable signal is the presence of colors the UI chrome never uses:
 *
 *   keyword  #bb9af7   string  #9ece6a   operator  #89ddff
 *
 * The harness drives the highlighter to land on both tabs first (a real-time sleep,
 * because the test renderer's waitForVisualIdle only advances microtasks/nextTick and
 * the 150ms debounce is a real setTimeout), so both tabs' spans are cached. It then
 * switches to a tab and captures the frame IMMEDIATELY — no real-time sleep, only
 * renderOnce + waitForVisualIdle — and asserts the incoming tab's syntax colors are
 * already present. They can only be present if the cached spans were restored
 * synchronously in the load effect, before the first frame was drawn.
 *
 * What is deliberately NOT asserted
 *
 *   - A type or number color. The tokenizer has no type token, and the sample's
 *     numeric literals live on lines below the viewport, so neither is guaranteed on
 *     screen. The three colors above are the ones the theme and the syntax theme do
 *     not share, and all three are produced by tokens in the sample's visible head.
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

/**
 * The syntax colors that no UI-chrome element ever uses, and that are guaranteed to
 * appear in the sample's visible head. Each is unique to the syntax theme: the theme
 * palette and the syntax theme share some hex values, but these three do not collide,
 * and all three are produced by tokens that appear in the first lines of each sample.
 */
const SAFE_COLORS = {
  keyword: "#bb9af7",
  string: "#9ece6a",
  operator: "#89ddff",
} as const;

interface Span {
  text: string;
  width: number;
  fg: { toInts(): number[] };
  bg: { toInts(): number[] };
}
interface Frame {
  lines: { spans: Span[] }[];
}

function hex(color: { toInts(): number[] }): string {
  const [r, g, b] = color.toInts();
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * The set of fg colors present in the frame, lowercased.
 */
function frameColors(frame: Frame): Set<string> {
  const colors = new Set<string>();
  for (const line of frame.lines) {
    for (const span of line.spans) {
      if (span.text.trim() !== "") colors.add(hex(span.fg).toLowerCase());
    }
  }
  return colors;
}

/**
 * Two tabs whose content produces the three safe colors in their visible head. Tab A
 * is keyword/string/operator-heavy on its first lines; tab B uses a different mix so
 * the two are distinguishable. Both are tall enough that the visible head is what the
 * viewport shows.
 */
function makeTabs(): EditorTab[] {
  // Tab A: keywords (import, type, from), string literals, and operators in the head.
  const aLines = [
    'import type { ReactNode } from "react"',
    'const a: string = "hello"',
    "let b = 1 + 2",
    "export default a",
  ];
  // Tab B: a different mix, still keyword/string/operator in the head.
  const bLines = [
    'const b = "world"',
    "function c() { return 3 }",
    "let d = a | b",
    "export default b",
  ];
  return [
    { path: "/tab/a.ts", name: "a.ts", content: aLines.join("\n"), filetype: "typescript" },
    { path: "/tab/b.ts", name: "b.ts", content: bLines.join("\n"), filetype: "typescript" },
  ];
}

async function main() {
  const setup = await createTestRenderer({ width: WIDTH, height: HEIGHT });
  const { renderOnce, waitForVisualIdle, captureSpans, dispose } = setup;
  const root = createRoot(setup.renderer);

  const tabs = makeTabs();
  const scrollOffsets: Record<string, ScrollOffset> = {};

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
        onScrollOffset={() => {}}
        onSelect={() => {}}
      />,
    );

  const frameColorsOf = async (): Promise<Set<string>> => {
    await renderOnce();
    await waitForVisualIdle();
    return frameColors(captureSpans());
  };

  console.log("=== per-tab highlight cache: warm-up ===");
  // Open on tab A and let the highlighter land, so A's spans are cached. The
  // highlighter is created asynchronously and the first frames paint with no
  // highlighting, so we wait in real time for the 150ms debounce to fire.
  render("/tab/a.ts");
  await sleep(300);
  let aColors = await frameColorsOf();
  check(
    "tab A is highlighted before the cache is read (keyword color present)",
    aColors.has(SAFE_COLORS.keyword),
    `colors: ${[...aColors].sort().join(", ")}`,
  );

  // Switch to tab B and let its highlighter land, so B's spans are cached.
  render("/tab/b.ts");
  await sleep(300);
  let bColors = await frameColorsOf();
  check(
    "tab B is highlighted before the cache is read (keyword color present)",
    bColors.has(SAFE_COLORS.keyword),
    `colors: ${[...bColors].sort().join(", ")}`,
  );

  console.log("\n=== per-tab highlight cache: first-frame-after-switch assertions ===");
  // Both tabs are now fully highlighted and cached. Switch back to tab A and capture
  // the frame IMMEDIATELY — no real-time sleep, only renderOnce + waitForVisualIdle.
  // The incoming tab's syntax colors can only be present if the cached spans were
  // restored synchronously in the load effect, before the first frame was drawn.
  render("/tab/a.ts");
  const immediateA = await frameColorsOf();
  check(
    "first frame on tab A carries the incoming tab's keyword color (restored from cache)",
    immediateA.has(SAFE_COLORS.keyword),
    `colors: ${[...immediateA].sort().join(", ")}`,
  );
  check(
    "first frame on tab A carries the incoming tab's string color (restored from cache)",
    immediateA.has(SAFE_COLORS.string),
    `colors: ${[...immediateA].sort().join(", ")}`,
  );
  check(
    "first frame on tab A carries the incoming tab's operator color (restored from cache)",
    immediateA.has(SAFE_COLORS.operator),
    `colors: ${[...immediateA].sort().join(", ")}`,
  );

  // The same, from B back to A: the first frame after the switch must already carry A's
  // colors, not the unhighlighted default.
  render("/tab/b.ts");
  const immediateB = await frameColorsOf();
  check(
    "first frame on tab B carries the incoming tab's keyword color (restored from cache)",
    immediateB.has(SAFE_COLORS.keyword),
    `colors: ${[...immediateB].sort().join(", ")}`,
  );
  check(
    "first frame on tab B carries the incoming tab's string color (restored from cache)",
    immediateB.has(SAFE_COLORS.string),
    `colors: ${[...immediateB].sort().join(", ")}`,
  );

  await dispose();

  if (failures > 0) {
    console.error(`\n${failures} assertion(s) failed`);
    process.exit(1);
  }
  console.log("\nall per-tab highlight-cache assertions passed");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
