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
import { palette } from "../src/shared/theme";
import type { EditorTab } from "../src/editor/editor-tab";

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

  it("highlights a Markdown file", async () => {
    const file = mockFile("notes.md", "# Heading\n\nplain `code`\n", "markdown");
    harness = await mountEditor({ tabs: [file], activePath: file.path });

    const tone = (text: string) => rgbToHex(spanWith(harness!.spans(), text)!.fg).toLowerCase();
    expect(tone("# Heading")).toBe("#7aa2f7");
    expect(tone("`code`")).toBe("#9ece6a");
    expect(tone("plain")).toBe("#c0caf5");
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

  it("fills the text area with the panel's color after every focus change", async () => {
    const file = mockFile("notes.txt", "plain words\n");
    harness = await mountEditor({ tabs: [file], activePath: file.path, focused: false });

    for (const [focused, surface] of [
      [false, palette.panel],
      [true, palette.surfaceFocus],
      [false, palette.panel],
    ] as const) {
      await harness.setProps({ focused });
      const words = spanWith(harness.spans(), "plain words");
      expect(rgbToHex(words!.bg).toLowerCase()).toBe(surface);
      const title = spanWith(harness.spans(), "code editor");
      expect(rgbToHex(title!.bg).toLowerCase()).toBe(surface);
    }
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

  it("pastes several lines at the caret and shows the caret again", async () => {
    const file = mockFile("long.txt", Array.from({ length: 80 }, (_, i) => `line ${i}`).join("\n"));
    harness = await mountEditor({ tabs: [file], activePath: file.path, scrollOffsets: { [file.path]: { x: 0, y: 40 } } });
    expect(harness.frame()).not.toContain("line 0 ");
    await harness.paste("one\ntwo ");
    expect(harness.calls().onContent.at(-1)).toStartWith("one\ntwo line 0\nline 1");
    expect(harness.frame()).toContain("two line 0");
    expect(harness.caretVisible()).toBe(true);
  });

  it("scrolls sideways with Shift and the wheel, and stops at both ends", async () => {
    const file = mockFile("wide.txt", `START${"-".repeat(75)}END`);
    harness = await mountEditor({ tabs: [file], activePath: file.path });
    for (let i = 0; i < 20; i++) await harness.scroll(30, 10, "down", { shift: true });
    expect(harness.frame()).toContain("END");
    expect(harness.frame()).not.toContain("START");
    for (let i = 0; i < 20; i++) await harness.scroll(30, 10, "up", { shift: true });
    expect(harness.frame()).toContain("START");
    expect(harness.frame()).not.toContain("END");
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

  describe("scrollbars", () => {
    /** 100 lines, too tall and too wide for the panel, so both tracks are drawn. */
    const big = mockFile(
      "big.ts",
      Array.from({ length: 100 }, (_, i) => `row${i + 1}. ${"x".repeat(150)}`).join("\n"),
    );

    async function mountBig(): Promise<EditorHarness> {
      harness = await mountEditor({ tabs: [big], activePath: big.path });
      return harness;
    }

    /** The cell where a glyph or text first appears in the frame. */
    function cellOf(editor: EditorHarness, text: string): { x: number; y: number } {
      const rows = editor.frame().split("\n");
      const y = rows.findIndex((row) => row.includes(text));
      expect(y).toBeGreaterThanOrEqual(0);
      const row = rows[y];
      return { x: [...row.slice(0, row.indexOf(text))].length, y };
    }

    /** One row of the frame, cell by cell, with its colors. */
    function rowCells(editor: EditorHarness, y: number): Array<{ char: string; fg: string; bg: string }> {
      return editor.spans().lines[y].spans.flatMap((span) =>
        [...span.text].map((char) => ({
          char,
          fg: rgbToHex(span.fg).toLowerCase(),
          bg: rgbToHex(span.bg).toLowerCase(),
        })),
      );
    }

    /** The first line number in the gutter. */
    function topLine(editor: EditorHarness): number {
      const match = editor.frame().match(/│\s+(\d+)\s/);
      expect(match).not.toBeNull();
      return Number(match![1]);
    }

    /** Drag the vertical thumb from the top of its track to the bottom. */
    async function dragToBottom(editor: EditorHarness): Promise<void> {
      const up = cellOf(editor, "▲");
      const down = cellOf(editor, "▼");
      await editor.press(up.x, up.y + 1);
      await editor.dragTo(up.x, up.y + 6);
      await editor.dragTo(up.x, down.y - 1);
    }

    it("scrolls to the end by thumb drag and stays there after the release", async () => {
      const editor = await mountBig();
      expect(editor.caretVisible()).toBe(true);

      await dragToBottom(editor);
      expect(editor.frame()).toContain("row100.");
      expect(editor.caretVisible()).toBe(false);

      const down = cellOf(editor, "▼");
      await editor.release(down.x, down.y - 1);
      expect(editor.frame()).toContain("row100.");
      expect(editor.caretVisible()).toBe(false);
    });

    it("scrolls half a page per arrow click, past the caret's line", async () => {
      const editor = await mountBig();
      const down = cellOf(editor, "▼");
      const rows = editor.frame().match(/row\d+\./g)!.length;
      for (let i = 1; i <= 3; i++) {
        const top = topLine(editor);
        await editor.click(down.x, down.y);
        expect(Math.abs(topLine(editor) - top - rows / 2)).toBeLessThanOrEqual(0.5);
      }
    });

    it("reports a press on an arrow or a track as focus", async () => {
      const editor = await mountBig();
      const up = cellOf(editor, "▲");
      let before = editor.calls().onSelect;
      // Already at the top, so this press scrolls nothing.
      await editor.press(up.x, up.y);
      expect(editor.calls().onSelect).toBeGreaterThan(before);
      await editor.release(up.x, up.y);

      before = editor.calls().onSelect;
      await editor.press(up.x, up.y + 1);
      expect(editor.calls().onSelect).toBeGreaterThan(before);
      await editor.release(up.x, up.y + 1);
    });

    it("fills the whole length with each bar, with an empty column beside the vertical one", async () => {
      const editor = await mountBig();
      const rows = editor.frame().split("\n").map((row) => [...row]);
      const up = cellOf(editor, "▲");
      const down = cellOf(editor, "▼");
      const left = cellOf(editor, "◀");
      const right = cellOf(editor, "▶");

      // Vertical: from the first line of the text to its last one, touching the text.
      expect(rows[up.y - 1][up.x - 1]).not.toBe("x");
      expect([rows[down.y + 1][down.x], rows[down.y + 2][down.x]]).toEqual([" ", "─"]);
      expect(rows[up.y][up.x - 1]).toBe("x");
      expect([rows[up.y][up.x + 1], rows[up.y][up.x + 2]]).toEqual([" ", "│"]);

      // Horizontal: from the margin to the vertical bar, touching the text and the frame.
      expect([rows[left.y][left.x - 2], rows[left.y][left.x - 1]]).toEqual(["│", " "]);
      expect([right.x + 1, right.y - 1]).toEqual([down.x, down.y]);
      expect(rows[right.y - 1][right.x]).toBe("x");
      expect(rows[right.y + 1][right.x]).toBe("─");
    });

    it("leaves a gap between the horizontal track and its arrows", async () => {
      const editor = await mountBig();
      const left = cellOf(editor, "◀");
      const right = cellOf(editor, "▶");
      const cells = rowCells(editor, left.y);
      for (const gap of [left.x + 1, right.x - 1]) {
        expect(cells[gap]).toMatchObject({ char: " ", bg: palette.surfaceFocus });
      }
      expect(cells[left.x + 2].char).toBe("▄");
      expect(cells[right.x - 2].char).toBe("▄");
    });

    it("draws the horizontal track and thumb at half height", async () => {
      const editor = await mountBig();
      const left = cellOf(editor, "◀");
      const right = cellOf(editor, "▶");
      const track = () => rowCells(editor, left.y).slice(left.x + 2, right.x - 1);
      const thumbCells = () => track().flatMap(({ fg }, i) => (fg === palette.accent ? [i] : []));

      const atStart = thumbCells();
      expect(track().every(({ char, bg }) => char === "▄" && bg === palette.surfaceFocus)).toBe(true);
      expect(track().at(-1)!.fg).toBe(palette.muted);
      expect(atStart[0]).toBe(0);

      await editor.press(left.x + 2, left.y);
      await editor.dragTo(right.x - 2, left.y);
      await editor.release(right.x - 2, left.y);
      await editor.hover(20, 8);
      const atEnd = thumbCells();
      expect(atEnd.at(-1)).toBe(track().length - 1);
      expect(atEnd.length).toBe(atStart.length);

      await editor.setProps({ focused: false });
      expect(track().every(({ char, bg }) => char === "▄" && bg === palette.panel)).toBe(true);
    });

    it("highlights the part under the pointer, focused or not", async () => {
      const editor = await mountBig();
      const up = cellOf(editor, "▲");
      const down = cellOf(editor, "▼");
      const left = cellOf(editor, "◀");
      const right = cellOf(editor, "▶");
      const parts = {
        up,
        down,
        left,
        right,
        verticalThumb: { x: up.x, y: up.y + 1 },
        horizontalThumb: { x: left.x + 2, y: left.y },
      };
      const tones = () =>
        Object.fromEntries(Object.entries(parts).map(([name, { x, y }]) => [name, rowCells(editor, y)[x].fg]));

      for (const focused of [true, false]) {
        await editor.setProps({ focused });
        const idle = tones();
        expect(new Set(Object.values(idle))).toEqual(new Set([focused ? palette.accent : palette.textDim]));
        for (const [name, { x, y }] of Object.entries(parts)) {
          await editor.hover(x, y);
          expect(tones()).toEqual({ ...idle, [name]: palette.highlight });
        }
        // The bare track is not a handle, and neither is the text.
        await editor.hover(up.x, down.y - 1);
        expect(tones()).toEqual(idle);
        await editor.hover(up.x, up.y);
        await editor.hover(20, 8);
        expect(tones()).toEqual(idle);
      }
    }, 20_000);

    it("keeps the thumb highlighted while it is dragged", async () => {
      const editor = await mountBig();
      const up = cellOf(editor, "▲");
      const down = cellOf(editor, "▼");
      const thumbTone = () => {
        for (let y = up.y + 1; y < down.y; y++) {
          const cell = rowCells(editor, y)[up.x];
          if (cell.char === "█") return cell.fg;
        }
        return null;
      };
      await editor.press(up.x, up.y + 1);
      await editor.dragTo(20, up.y + 6);
      expect(topLine(editor)).toBeGreaterThan(1);
      expect(thumbTone()).toBe(palette.highlight);
      // Changing focus mid-drag does not reset it.
      await editor.setProps({ focused: false });
      expect(thumbTone()).toBe(palette.highlight);
      await editor.release(20, up.y + 6);
      expect(thumbTone()).toBe(palette.textDim);
    });

    it("keeps both thumbs visible when the panel loses focus", async () => {
      const editor = await mountBig();
      await editor.setProps({ focused: false });

      const up = cellOf(editor, "▲");
      const vertical = rowCells(editor, up.y + 1)[up.x];
      expect(vertical).toEqual({ char: "█", fg: palette.textDim, bg: palette.muted });

      const left = cellOf(editor, "◀");
      const horizontal = rowCells(editor, left.y).slice(left.x + 2, cellOf(editor, "▶").x - 1);
      expect(horizontal[0].fg).toBe(palette.textDim);
      expect(horizontal.at(-1)!.fg).toBe(palette.muted);
      expect(palette.textDim).not.toBe(palette.muted);
    });

    it("dims the arrows when the panel loses focus", async () => {
      const editor = await mountBig();
      const arrowTone = () => rgbToHex(spanWith(editor.spans(), "▲")!.fg).toLowerCase();
      expect(arrowTone()).toBe(palette.accent);
      await editor.setProps({ focused: false });
      expect(arrowTone()).toBe(palette.textDim);
    });

    it("holds the view when the thumb is pressed after a wheel scroll", async () => {
      const editor = await mountBig();
      await editor.click(20, 6);
      for (let i = 0; i < 12; i++) await editor.scroll(20, 10, "down");
      const top = topLine(editor);
      expect(top).toBe(13);

      const up = cellOf(editor, "▲");
      const thumb = up.y + 1 + Math.floor((12 / 100) * (cellOf(editor, "▼").y - up.y - 1));
      await editor.press(up.x, thumb + 1);
      await editor.release(up.x, thumb + 1);
      expect(topLine(editor)).toBe(top);
    });

    it("scrolls by wheel past the caret in a freshly opened file", async () => {
      const editor = await mountBig();
      for (let i = 0; i < 5; i++) await editor.scroll(20, 10, "down");
      expect(topLine(editor)).toBe(6);
      expect(editor.caretVisible()).toBe(false);

      await editor.type("Q");
      expect(editor.frame()).toContain("Qrow1.");
      expect(editor.caretVisible()).toBe(true);
    });

    it("brings the caret back on typing after a click and a wheel scroll", async () => {
      const editor = await mountBig();
      await editor.click(20, 6);
      for (let i = 0; i < 12; i++) await editor.scroll(20, 10, "down");
      expect(topLine(editor)).toBe(13);
      await editor.type("Q");
      expect(topLine(editor)).toBeLessThan(13);
      expect(editor.caretVisible()).toBe(true);
    });

    it("keeps a text selection while the wheel scrolls", async () => {
      const editor = await mountBig();
      await editor.press(20, 6);
      await editor.dragTo(30, 8);
      await editor.release(30, 8);
      const before = editor.calls().onContent.length;
      for (let i = 0; i < 12; i++) await editor.scroll(20, 10, "down");
      expect(topLine(editor)).toBe(13);
      // Typing replaces the selection, which spans three lines.
      await editor.type("Q");
      const written = editor.calls().onContent;
      expect(written.length).toBeGreaterThan(before);
      expect(written[written.length - 1].split("\n").length).toBe(98);
    });

    it("scrolls away from the caret after a Shift+arrow selection", async () => {
      const editor = await mountBig();
      await editor.arrowDown(true);
      for (let i = 0; i < 6; i++) await editor.scroll(20, 10, "down");
      expect(topLine(editor)).toBe(7);

      await dragToBottom(editor);
      const down = cellOf(editor, "▼");
      await editor.release(down.x, down.y - 1);
      expect(editor.frame()).toContain("row100.");

      // The selection (line 1 up to the cell under the caret on line 2) is still
      // there to type over.
      await editor.type("Q");
      expect(editor.frame()).toContain("Qow2.");
      expect(editor.frame()).not.toContain("row1.");
    });

    it("brings the caret back into view on the next key", async () => {
      const editor = await mountBig();
      await dragToBottom(editor);
      const down = cellOf(editor, "▼");
      await editor.release(down.x, down.y - 1);

      await editor.type("Q");
      expect(editor.frame()).toContain("Qrow1.");
      expect(editor.caretVisible()).toBe(true);

      await dragToBottom(editor);
      await editor.release(down.x, down.y - 1);
      expect(editor.frame()).toContain("row100.");
      await editor.arrowDown();
      expect(editor.frame()).toContain("row2.");
      expect(editor.caretVisible()).toBe(true);
    });

    it("hides the caret when its column scrolls out sideways", async () => {
      const editor = await mountBig();
      const right = cellOf(editor, "▶");
      await editor.click(right.x, right.y);
      expect(editor.frame()).not.toContain("row1.");
      expect(editor.caretVisible()).toBe(false);

      const left = cellOf(editor, "◀");
      // OpenTUI rounds half of an odd width up, so one click can stop a column before the start.
      await editor.click(left.x, left.y);
      await editor.click(left.x, left.y);
      expect(editor.frame()).toContain("row1.");
      expect(editor.caretVisible()).toBe(true);
    });

    describe("thumb size", () => {
      /** The vertical thumb's length and its track's, in cells. */
      function thumb(editor: EditorHarness): { size: number; track: number } {
        const up = cellOf(editor, "▲");
        const down = cellOf(editor, "▼");
        const rows = editor.frame().split("\n").slice(up.y + 1, down.y);
        const cells = rows.map((row) => [...row][up.x]);
        const size = cells.reduce((sum, cell) => sum + (cell === "█" ? 1 : cell === "▀" || cell === "▄" ? 0.5 : 0), 0);
        return { size, track: cells.length };
      }

      /** Assert the thumb takes the share of the track that the visible rows take of the file. */
      function expectProportional(editor: EditorHarness, lines: number): void {
        const visible = editor.frame().match(/line\d+\./g)!.length;
        const { size, track } = thumb(editor);
        // The thumb is drawn in half cells, rounded down.
        expect(Math.abs(size - (track * visible) / lines)).toBeLessThanOrEqual(0.5);
      }

      const file = (lines: number) =>
        mockFile(`${lines}.ts`, Array.from({ length: lines }, (_, i) => `line${i + 1}.`).join("\n"));

      it("matches the visible share of the file", async () => {
        for (const lines of [25, 30, 60]) {
          harness = await mountEditor({ tabs: [file(lines)], activePath: `/mock/${lines}.ts` });
          expectProportional(harness, lines);
          await harness.unmount();
          harness = null;
        }
      });

      it("stays right after a tab that fits the panel", async () => {
        const tabs = [file(3), file(60)];
        harness = await mountEditor({ tabs, activePath: tabs[0].path });
        await harness.setProps({ activePath: tabs[1].path });
        expectProportional(harness, 60);
      });

      it("covers the visible share of the columns too", async () => {
        // 100 columns, less than twice the panel's width.
        const wide = mockFile("wide.ts", "x".repeat(100));
        harness = await mountEditor({ tabs: [wide], activePath: wide.path });
        const left = cellOf(harness, "◀");
        const track = rowCells(harness, left.y).slice(left.x + 2, cellOf(harness, "▶").x - 1);
        const size = track.filter(({ fg }) => fg === palette.accent).length;
        const visible = harness.frame().match(/x{20,}/)![0].length;
        expect(Math.abs(size - (track.length * visible) / 100)).toBeLessThan(1);
      });
    });

    describe("across tab switches", () => {
      const small = mockFile("small.ts", "small file\n");
      const other = mockFile("other.ts", Array.from({ length: 60 }, (_, i) => `other${i + 1}.`).join("\n"));

      /** Switch tabs the way the view does: saved positions come back as props. */
      async function switchTo(editor: EditorHarness, tab: EditorTab): Promise<void> {
        const scrollOffsets = Object.fromEntries(
          editor.calls().onScrollOffset.map(({ path, offset }) => [path, offset]),
        );
        const carets = Object.fromEntries(editor.calls().onCaret.map(({ path, caret }) => [path, caret]));
        await editor.setProps({ activePath: tab.path, scrollOffsets, carets });
      }

      async function mountTabs(): Promise<EditorHarness> {
        harness = await mountEditor({ tabs: [big, other, small], activePath: big.path });
        return harness;
      }

      it("restores each tab's own position", async () => {
        const editor = await mountTabs();
        for (let i = 0; i < 12; i++) await editor.scroll(20, 10, "down");
        for (let i = 0; i < 3; i++) await editor.scroll(20, 10, "right");
        const bigFrame = editor.frame();
        expect(topLine(editor)).toBe(13);

        await switchTo(editor, other);
        expect(topLine(editor)).toBe(1);
        for (let i = 0; i < 7; i++) await editor.scroll(20, 10, "down");
        expect(topLine(editor)).toBe(8);

        await switchTo(editor, big);
        // Same rows, same columns, same thumbs.
        expect(editor.frame()).toBe(bigFrame);
        await switchTo(editor, other);
        expect(topLine(editor)).toBe(8);
      });

      it("restores the very end, though the other tab has no tracks", async () => {
        const editor = await mountTabs();
        await dragToBottom(editor);
        const down = cellOf(editor, "▼");
        await editor.release(down.x, down.y - 1);
        const right = cellOf(editor, "▶");
        // The track ends two cells before the arrow: there is a gap between them.
        await editor.press(right.x - 2, right.y);
        await editor.release(right.x - 2, right.y);
        const atEnd = editor.frame();

        await switchTo(editor, small);
        expect(editor.frame()).toContain("small file");
        await switchTo(editor, big);
        expect(editor.frame()).toBe(atEnd);
      });

      it("restores a visible caret, and types where it was left", async () => {
        const editor = await mountTabs();
        for (let i = 0; i < 12; i++) await editor.scroll(20, 10, "down");
        const row20 = cellOf(editor, "row20.");
        await editor.click(row20.x + 3, row20.y);
        const before = editor.frame();

        await switchTo(editor, other);
        await switchTo(editor, big);
        expect(editor.frame()).toBe(before);
        expect(editor.caretVisible()).toBe(true);

        await editor.type("Q");
        expect(editor.frame()).toContain("rowQ20.");
        expect(topLine(editor)).toBe(13);
      });

      it("restores a caret that was scrolled out of view", async () => {
        const editor = await mountTabs();
        const row5 = cellOf(editor, "row5.");
        await editor.click(row5.x + 3, row5.y);
        for (let i = 0; i < 40; i++) await editor.scroll(20, 10, "down");

        await switchTo(editor, small);
        await switchTo(editor, big);
        expect(topLine(editor)).toBe(41);
        expect(editor.caretVisible()).toBe(false);

        await editor.type("Q");
        expect(editor.frame()).toContain("rowQ5.");
        expect(editor.caretVisible()).toBe(true);
      });

      it("scrolls on from the restored position", async () => {
        const editor = await mountTabs();
        for (let i = 0; i < 12; i++) await editor.scroll(20, 10, "down");
        await switchTo(editor, small);
        await switchTo(editor, big);
        await editor.scroll(20, 10, "down");
        expect(topLine(editor)).toBe(14);
        await editor.scroll(20, 10, "up");
        await editor.scroll(20, 10, "up");
        expect(topLine(editor)).toBe(12);
      });
    });

    it("opens another tab at its own top after a scrollbar drag", async () => {
      const other = mockFile("other.ts", Array.from({ length: 60 }, (_, i) => `other${i + 1}.`).join("\n"));
      harness = await mountEditor({ tabs: [big, other], activePath: big.path });
      await dragToBottom(harness);
      const down = cellOf(harness, "▼");
      await harness.release(down.x, down.y - 1);

      await harness.setProps({ activePath: other.path });
      expect(harness.frame()).toContain("other1.");
    });
  });
});
