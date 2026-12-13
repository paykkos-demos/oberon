/**
 * Code-editor syntax-highlighting verification harness.
 *
 * Renders CodeTreeView directly (bypassing the welcome screen), waits until the
 * `<code>` element has actually been painted with its syntax colors, then reads
 * the frame's spans and asserts each token class is drawn in the color its
 * tree-sitter scope maps to.
 *
 * Why a color-presence wait and not a stability wait:
 *
 * The tree-sitter highlighter runs asynchronously in a worker, so the very first
 * frames paint the code with no highlighting at all — every token in the default
 * `#ffffff`. That unhighlighted frame is perfectly "stable" (two consecutive
 * captures agree), so a "re-render until the snapshot stops changing" loop can
 * settle on the pre-highlight frame and read white-on-white. The measured landing
 * time of the highlight also varies (roughly 75–320ms across fresh renderer
 * lifecycles), so a fixed pass count is fragile.
 *
 * The reliable signal is the presence of colors the UI chrome never uses. The
 * theme palette and the syntax theme share some hex values (comment, function,
 * variable, punctuation, boolean), but these four do not collide with anything:
 *
 *   keyword  #bb9af7
 *   string   #9ece6a
 *   number   #f78c6c
 *   type     #2ac3de
 *
 * The harness polls the frame until all four are present (with a real timeout),
 * which can only happen once the highlighter has landed, and only then reads the
 * token→color pairs.
 */
import { createTestRenderer } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { CodeTreeView } from "../src/components/views/CodeTreeView";

interface Span {
  text: string;
  width: number;
  fg: { toInts(): number[] };
  bg: { toInts(): number[] };
}
interface Frame {
  lines: { spans: Span[] }[];
}
interface Capture {
  renderOnce: () => Promise<void>;
  waitForVisualIdle: () => Promise<void>;
  captureSpans: () => Frame;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The four syntax colors that no UI-chrome element ever uses. */
const SAFE_COLORS = {
  keyword: "#bb9af7",
  string: "#9ece6a",
  number: "#f78c6c",
  type: "#2ac3de",
} as const;

/** How long to wait for the async highlighter to land before giving up. */
const HIGHLIGHT_TIMEOUT_MS = 5000;

function hex(color: { toInts(): number[] }): string {
  const [r, g, b] = color.toInts();
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

let failures = 0;
function expect(label: string, actual: string, wanted: string) {
  const ok = actual.toLowerCase() === wanted.toLowerCase();
  if (!ok) failures++;
  console.log(
    `  ${ok ? "PASS" : "FAIL"}  ${label}: ${actual}${ok ? "" : ` (want ${wanted})`}`,
  );
}
function assertTrue(label: string, ok: boolean) {
  if (!ok) failures++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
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
 * Renders and captures until the frame contains all the expected syntax colors,
 * or the timeout elapses.
 *
 * Each pass forces a render and waits for the scheduler to idle, then reads the
 * frame. The tree-sitter worker's response is a separate macrotask, so a pass can
 * complete before the highlight is applied; the loop keeps going until the
 * frame's colors stop being the all-white default and actually include the
 * keyword/string/number/type colors, which only the highlighted frame has.
 */
async function waitForHighlight(capture: Capture, timeoutMs: number): Promise<Frame> {
  const deadline = Date.now() + timeoutMs;
  let last: Frame | null = null;
  const wanted = Object.values(SAFE_COLORS).map((c) => c.toLowerCase());

  while (Date.now() < deadline) {
    await capture.renderOnce();
    await capture.waitForVisualIdle();
    last = capture.captureSpans();

    // All four safe colors present can only happen once the highlighter has
    // landed, since the unhighlighted frame paints every token the default
    // #ffffff and uses none of these.
    const present = frameColors(last);
    if (wanted.every((color) => present.has(color))) return last;
    await sleep(2);
  }

  throw new Error(
    `waitForHighlight: the frame never picked up the expected syntax colors ` +
      `(waited ${timeoutMs}ms). The last frame had colors: ` +
      `${[...frameColors(last ?? { lines: [] })].join(", ") || "(none)"}`,
  );
}

/**
 * The first span whose trimmed text is exactly `needle`, or null if no span matches.
 *
 * Exact (not substring) matching is what disambiguates the token classes. The sample
 * source deliberately includes string literals that look like keywords — e.g. the
 * `"return"` inside `new Set(["const", "let", "return", ...])` — so a substring
 * search for `return` would hit that string-literal span (green) before ever reaching
 * the real `return` keyword (purple). Exact equality separates them cleanly:
 *
 *   - the keyword span's text is exactly `return`
 *   - the string-literal span's text is exactly `"return"` (quotes included)
 *
 * and `"return"` !== `return`, so only the keyword matches a bare `return` needle.
 * Span text is trimmed first because the renderer groups a token with the whitespace
 * that precedes it (a span can read `" kind"` rather than `"kind"`).
 */
function findSpan(frame: Frame, needle: string): Span | null {
  for (const line of frame.lines) {
    for (const span of line.spans) {
      if (span.text.trim() === needle) return span;
    }
  }
  return null;
}

/** The fg color of the first span whose trimmed text is exactly `needle`, or "(absent)". */
function fgOf(frame: Frame, needle: string): string {
  const span = findSpan(frame, needle);
  return span ? hex(span.fg) : "(absent)";
}

async function main() {
  // The sample module is 40 lines tall, so the frame must be tall enough to show
  // every asserted token (e.g. the `return` keyword near the bottom). A 30-row
  // frame clips the tail of the buffer and the token never lands in the capture.
  const setup = await createTestRenderer({ width: 100, height: 50 });
  const { renderer, renderOnce, waitForVisualIdle, captureSpans, dispose } =
    setup;
  const capture: Capture = { renderOnce, waitForVisualIdle, captureSpans };

  const root = createRoot(renderer);
  root.render(<CodeTreeView />);

  console.log("=== code editor: waiting for the highlighter to land ===");
  const start = Date.now();
  const frame = await waitForHighlight(capture, HIGHLIGHT_TIMEOUT_MS);
  console.log(`  highlight landed in ${Date.now() - start}ms`);

  console.log("\n=== code editor: token → color assertions ===");

  console.log("\n  -- keywords --");
  expect("keyword 'import' fg", fgOf(frame, "import"), SAFE_COLORS.keyword);
  expect("keyword 'interface' fg", fgOf(frame, "interface"), SAFE_COLORS.keyword);
  expect("keyword 'const' fg", fgOf(frame, "const"), SAFE_COLORS.keyword);
  expect("keyword 'export' fg", fgOf(frame, "export"), SAFE_COLORS.keyword);
  expect("keyword 'function' fg", fgOf(frame, "function"), SAFE_COLORS.keyword);
  expect("keyword 'return' fg", fgOf(frame, "return"), SAFE_COLORS.keyword);
  expect("keyword 'if' fg", fgOf(frame, "if"), SAFE_COLORS.keyword);
  expect("keyword 'for' fg", fgOf(frame, "for"), SAFE_COLORS.keyword);
  expect("keyword 'let' fg", fgOf(frame, "let"), SAFE_COLORS.keyword);

  console.log("\n  -- strings --");
  expect("string '\"./color\"' fg", fgOf(frame, '"./color"'), SAFE_COLORS.string);
  expect("string '\"keyword\"' fg", fgOf(frame, '"keyword"'), SAFE_COLORS.string);

  console.log("\n  -- numbers --");
  // The only numeric literals in the sample are the loop bound `0` and the
  // increment `1` in `i = 0; i < source.length; i += 1`.
  expect("number '0' fg", fgOf(frame, "0"), SAFE_COLORS.number);
  expect("number '1' fg", fgOf(frame, "1"), SAFE_COLORS.number);

  console.log("\n  -- types --");
  expect("type 'Token' fg", fgOf(frame, "Token"), SAFE_COLORS.type);
  expect("type 'string' fg", fgOf(frame, "string"), SAFE_COLORS.type);

  await dispose();

  if (failures > 0) {
    console.error(`\n${failures} assertion(s) failed`);
    process.exit(1);
  }
  console.log("\nall code-editor syntax-highlighting assertions passed");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
