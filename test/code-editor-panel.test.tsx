/**
 * Unit tests for the code editor panel (`CodeEditorPanel.tsx`).
 *
 * The panel is mounted in a headless OpenTUI test renderer and driven with
 * mock files — in-memory buffers, nothing touches the disk — and the frame it
 * draws is asserted on, both as text and as colored spans.
 */
import { afterEach, describe, expect, it } from "bun:test";
import { rgbToHex, type CapturedFrame, type CapturedSpan } from "@opentui/core";
import { mountEditor, type EditorHarness } from "./utils/editor-harness";
import { palette } from "../src/theme";
import type { EditorTab } from "../src/store/editor";

/**
 * One mock file: an in-memory buffer with the shape the editor store hands the
 * panel. The path is the tab's key, the name is what the tab bar paints.
 */
function mockFile(name: string, content: string, filetype = "typescript"): EditorTab {
  return { path: `/mock/${name}`, name, filetype, content };
}

/** The first span whose text contains the needle, across every row of the frame. */
function spanWith(frame: CapturedFrame, needle: string): CapturedSpan | undefined {
  for (const line of frame.lines) {
    for (const span of line.spans) {
      if (span.text.includes(needle)) return span;
    }
  }
  return undefined;
}

describe("CodeEditorPanel", () => {
  let harness: EditorHarness | null = null;

  afterEach(async () => {
    if (harness !== null) {
      await harness.unmount();
      harness = null;
    }
  });

  it("renders the panel with a mock file", async () => {
    const file = mockFile("example.ts", 'const greeting = "hello";\n// a mocked file\nexport default greeting;\n');
    harness = await mountEditor({ tabs: [file], activePath: file.path });

    const frame = harness.frame();

    // The panel's own chrome: the title on its border...
    expect(frame).toContain("code editor");
    // ...and the tab bar's chip for the open file.
    expect(frame).toContain("example.ts");
    // The buffer's content, line for line.
    expect(frame).toContain('const greeting = "hello";');
    expect(frame).toContain("// a mocked file");
    expect(frame).toContain("export default greeting;");
    // The gutter's line numbers, one per visible row. None of the content
    // carries a digit, so every digit in the frame is a gutter number.
    expect(frame).toContain("1");
    expect(frame).toContain("2");
    expect(frame).toContain("3");
  });

  it("shows the empty state when no file is open", async () => {
    harness = await mountEditor({ tabs: [], activePath: null });

    const frame = harness.frame();
    // The empty surface replaces the textarea, the gutter, and the tracks.
    expect(frame).toContain("no file open");
    // The frame stays intact: the title still renders above the empty surface.
    expect(frame).toContain("code editor");
  });

  it("paints the focused and unfocused states with the palette's two text tones", async () => {
    const file = mockFile("example.ts", "const greeting = \"hello\";\n");
    harness = await mountEditor({ tabs: [file], activePath: file.path, focused: true });

    const focusedTitle = spanWith(harness.spans(), "code editor");
    expect(focusedTitle).toBeDefined();
    expect(rgbToHex(focusedTitle!.fg).toLowerCase()).toBe(palette.text);

    await harness.setProps({ focused: false });

    const unfocusedTitle = spanWith(harness.spans(), "code editor");
    expect(unfocusedTitle).toBeDefined();
    expect(rgbToHex(unfocusedTitle!.fg).toLowerCase()).toBe(palette.textDim);
  });

  it("draws the scroll tracks only while the buffer can scroll", async () => {
    // A buffer taller than the terminal: the vertical track's arrows and thumb.
    const tall = Array.from({ length: 30 }, (_, i) => `line ${i + 1}`);
    harness = await mountEditor({ tabs: [mockFile("tall.ts", tall.join("\n"))], activePath: "/mock/tall.ts" });

    // The arrows are the track's own marks, and the only glyphs the panel draws
    // that no other element uses. The thumb's solid block (█) is ambiguous — the
    // tab-bar icon also falls back to block glyphs when there is no image
    // protocol — but never to an arrow, so the arrows are the unambiguous signal.
    const tallFrame = harness.frame();
    expect(tallFrame).toContain("▲");
    expect(tallFrame).toContain("▼");
    // The buffer's lines are short, so the horizontal axis cannot scroll.
    expect(tallFrame).not.toContain("◀");
    expect(tallFrame).not.toContain("▶");

    // A buffer that fits the terminal: no rails at all, not even an empty one.
    await harness.setProps({
      tabs: [mockFile("short.ts", "const greeting = \"hello\";\n")],
      activePath: "/mock/short.ts",
    });

    const shortFrame = harness.frame();
    expect(shortFrame).not.toContain("▲");
    expect(shortFrame).not.toContain("▼");
    expect(shortFrame).not.toContain("◀");
    expect(shortFrame).not.toContain("▶");
  });

  it("writes typed text back through onContent", async () => {
    const file = mockFile("example.ts", "const a = 1;\n");
    harness = await mountEditor({ tabs: [file], activePath: file.path });

    await harness.type("hello world");

    expect(harness.frame()).toContain("hello world");
    const typed = harness.calls().onContent;
    expect(typed.length).toBeGreaterThan(0);
    expect(typed[typed.length - 1]).toContain("hello world");
  });

  it("loads the incoming tab's file and saves the outgoing tab's scroll", async () => {
    const a = mockFile("a.ts", "const first = true;\n");
    const b = mockFile("b.ts", "const second = true;\n");
    harness = await mountEditor({
      tabs: [a, b],
      activePath: a.path,
      scrollOffsets: { [b.path]: { x: 0, y: 3 } },
    });

    expect(harness.frame()).toContain("const first = true;");
    expect(harness.frame()).not.toContain("const second = true;");

    await harness.setProps({ activePath: b.path });

    expect(harness.frame()).toContain("const second = true;");
    expect(harness.frame()).not.toContain("const first = true;");
    // The offset the outgoing tab was left at was saved before its content was
    // replaced.
    const saved = harness.calls().onScrollOffset;
    expect(saved.some((call) => call.path === a.path)).toBe(true);
  });
});