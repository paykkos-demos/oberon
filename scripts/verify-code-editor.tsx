/**
 * Code-editor syntax-highlighting verification harness.
 *
 * Renders CodeTreeView directly (bypassing the welcome screen), waits until the
 * editor pane has actually been painted with its syntax colors, then reads the
 * frame's spans and asserts each token class is drawn in the color the
 * ts-syntax-highlighter token→style mapping assigns it.
 *
 * Why a color-presence wait and not a stability wait:
 *
 * The highlighter is created asynchronously (`createHighlighter` returns a
 * promise) and the first frames paint the code with no highlighting at all —
 * every token in the default text color. That unhighlighted frame is perfectly
 * "stable" (two consecutive captures agree), so a "re-render until the snapshot
 * stops changing" loop can settle on the pre-highlight frame and read
 * text-on-text. The measured landing time of the highlight also varies, so a
 * fixed pass count is fragile.
 *
 * The reliable signal is the presence of colors the UI chrome never uses. The
 * theme palette and the syntax theme share some hex values (comment, function,
 * variable, punctuation, boolean), but these three do not collide with anything
 * and are all guaranteed to appear in the sample's visible head:
 *
 *   keyword  #bb9af7   (import/type/from/interface/readonly, and the builtin
 *                      types `string`/`number`, which the tokenizer classes as
 *                      keywords)
 *   string   #9ece6a   ("./color", "keyword", "identifier", …)
 *   operator #89ddff   (: = | and friends)
 *
 * The harness polls the frame until all three are present (with a real
 * timeout), which can only happen once the highlighter has landed, and only
 * then reads the token→color pairs.
 *
 * What is deliberately NOT asserted:
 *
 *   - A `type` color. The tokenizer has no `type` token type, so the mapping
 *     never emits one; the builtin type `string`/`number` are painted with the
 *     keyword color instead.
 *   - A `number` color. The sample's numeric literals (`26`, `97`, `10`, …)
 *     live on lines far below the 50-row viewport, so no numeric token is
 *     captured; the only `number`-looking text in view is the string literal
 *     `"number"`, which is a string.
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

/**
 * The syntax colors that no UI-chrome element ever uses, and that are
 * guaranteed to appear in the sample's visible head.
 *
 * Each is unique to the syntax theme: the theme palette (`theme.ts`) and the
 * syntax theme (`syntax.ts`) share some hex values — comment, function,
 * variable, punctuation, boolean all collide with a chrome color — but these
 * three do not, and all three are produced by tokens that appear in the first
 * ~48 lines of the sample.
 */
const SAFE_COLORS = {
  keyword: "#bb9af7",
  string: "#9ece6a",
  operator: "#89ddff",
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
 * frame. The highlighter is created asynchronously, so a pass can complete
 * before the highlight is applied; the loop keeps going until the frame's
 * colors stop being the unhighlighted default and actually include the
 * keyword/string/operator colors, which only the highlighted frame has.
 */
async function waitForHighlight(capture: Capture, timeoutMs: number): Promise<Frame> {
  const deadline = Date.now() + timeoutMs;
  let last: Frame | null = null;
  const wanted = Object.values(SAFE_COLORS).map((c) => c.toLowerCase());

  while (Date.now() < deadline) {
    await capture.renderOnce();
    await capture.waitForVisualIdle();
    last = capture.captureSpans();

    // All three safe colors present can only happen once the highlighter has
    // landed, since the unhighlighted frame paints every token in the single
    // default text color and uses none of these.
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
  // A 50-row viewport shows the sample's visible head, which is where every
  // asserted token lives (keywords, string literals, and operators all appear in
  // the first ~48 lines). A shorter frame would clip the buffer and the last
  // asserted token would never land in the capture.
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

  // The sample's visible head (first ~48 lines) is dense with keywords, string
  // literals, and operators, and sparse with numeric literals and type tokens, so
  // the assertions target what is actually on screen. Each token below is matched
  // by its exact (trimmed) span text, which is what disambiguates a bare keyword
  // like `string` from the string literal `"string"` (quotes included).

  console.log("\n  -- keywords --");
  expect("keyword 'import' fg", fgOf(frame, "import"), SAFE_COLORS.keyword);
  expect("keyword 'interface' fg", fgOf(frame, "interface"), SAFE_COLORS.keyword);
  expect("keyword 'readonly' fg", fgOf(frame, "readonly"), SAFE_COLORS.keyword);
  expect("keyword 'type' fg", fgOf(frame, "type"), SAFE_COLORS.keyword);
  expect("keyword 'from' fg", fgOf(frame, "from"), SAFE_COLORS.keyword);

  console.log("\n  -- strings --");
  expect("string '\"./color\"' fg", fgOf(frame, '"./color"'), SAFE_COLORS.string);
  expect("string '\"./math\"' fg", fgOf(frame, '"./math"'), SAFE_COLORS.string);
  expect("string '\"keyword\"' fg", fgOf(frame, '"keyword"'), SAFE_COLORS.string);
  expect("string '\"identifier\"' fg", fgOf(frame, '"identifier"'), SAFE_COLORS.string);
  expect("string '\"punctuation\"' fg", fgOf(frame, '"punctuation"'), SAFE_COLORS.string);

  console.log("\n  -- operators --");
  // `:` in a type annotation, `=` in a type alias, and `|` in a union are all
  // classified as operators by the tokenizer.
  expect("operator ':' fg", fgOf(frame, ":"), SAFE_COLORS.operator);
  expect("operator '=' fg", fgOf(frame, "="), SAFE_COLORS.operator);
  expect("operator '|' fg", fgOf(frame, "|"), SAFE_COLORS.operator);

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
