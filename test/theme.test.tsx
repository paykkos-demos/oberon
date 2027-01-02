/** The contrast of the colors, by WCAG 2 level AA. */
import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { rgbToHex } from "@opentui/core";
import type { TestRendererSetup } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { App } from "../src/app/App";
import { useFocusStore } from "../src/app/focus-store";
import { useViewStore } from "../src/app/view-store";
import { useEditorStore } from "../src/editor/editor-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { syntaxStyles } from "../src/highlighting/syntax-styles";
import { palette } from "../src/shared/theme";
import { createAppRenderer } from "./utils/app-renderer";
import { createTempProject } from "./utils/temp-project";

const TEXT = 4.5;
const MARK = 3;

function luminance(color: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((at) => parseInt(color.slice(at, at + 2), 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

type Name = keyof typeof palette;
const SURFACES: Name[] = ["background", "panel", "surfaceFocus", "surfaceHover", "surfaceSelected", "field"];
const PAIRS: Array<{ colors: Name[]; on: Name[]; least: number }> = [
  { colors: ["text", "textDim", "muted", "accent", "highlight", "gitModified", "gitAdded", "gitDeleted"], on: SURFACES, least: TEXT },
  { colors: ["text", "textDim", "muted", "gitAdded", "gitDeleted"], on: ["diffAdded", "diffRemoved"], least: TEXT },
  { colors: ["markedText"], on: ["marked"], least: TEXT },
  // The numbers and signs on the tabs of the navigation panel.
  { colors: ["background"], on: ["accent", "highlight", "gitDeleted", "gitAdded"], least: TEXT },
  { colors: ["borderDim"], on: SURFACES, least: MARK },
  { colors: ["marked"], on: ["background", "panel", "surfaceFocus"], least: MARK },
  { colors: ["accent", "textDim", "highlight"], on: ["track"], least: MARK },
];

describe("The theme", () => {
  it("tells the contrast", () => {
    expect(contrast("#ffffff", "#000000")).toBeCloseTo(21);
    expect(contrast("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
  });

  it("has enough contrast in the interface", () => {
    const weak = PAIRS.flatMap(({ colors, on, least }) =>
      colors.flatMap((color) => on.filter((surface) => contrast(palette[color], palette[surface]) < least).map((surface) => `${color} on ${surface}`)));
    expect(weak).toEqual([]);
  });

  it("has enough contrast in code", () => {
    const weak = Object.entries(syntaxStyles).filter(([, { fg, bg }]) =>
      (bg === undefined ? [palette.panel, palette.surfaceFocus, palette.field, palette.diffAdded, palette.diffRemoved] : [bg as string]).some((surface) => contrast(fg as string, surface) < TEXT));
    expect(weak.map(([name]) => name)).toEqual([]);
  });
});

describe("The colors on screen", () => {
  const project = createTempProject();
  const file = path.join(project, "colors.ts");
  fs.writeFileSync(file, `// A comment\n/** A doc */\nexport const a = [1, "b", /c/g, \`\${true}\`];\n${"function d() {}\n".repeat(60)}`);
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  const settle = async (ms = 150) => {
    await Bun.sleep(ms);
    await setup.flush();
  };
  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    useEditorStore.getState().closeAll();
    useTreeStore.getState().openFolder(project);
    useViewStore.setState({ view: "code-tree" });
    useEditorStore.getState().open(file);
    setup = await createAppRenderer({ width: 100, height: 30, kittyKeyboard: true });
    root = createRoot(setup.renderer);
    act(() => root.render(<App onExit={() => {}} />));
    await settle(400);
  });
  afterEach(() => {
    act(() => root.unmount());
    setup.renderer.destroy();
  });
  afterAll(() => {
    useEditorStore.getState().closeAll();
    useTreeStore.getState().openFolder(process.cwd());
  });

  /** Texts that are too weak. Frames and the arrows for folding are marks. Pictures are drawn with blocks here, and scrollbars have a track. */
  const weakTexts = () =>
    setup.captureSpans().lines.flatMap(({ spans }) => spans).flatMap(({ text, fg, bg }) => {
      const shown = text.replace(/[\s\u2580-\u259f]/g, "");
      if (shown === "") return [];
      const least = /^[\u2500-\u257f▾▸]+$/.test(shown) ? MARK : TEXT;
      const ratio = contrast(rgbToHex(fg), rgbToHex(bg));
      return ratio < least ? [`${shown} ${ratio.toFixed(2)}`] : [];
    });

  it.each(["navigation", "editor"] as const)("have enough contrast with the focus on the %s", async (focused) => {
    act(() => useFocusStore.setState({ focused }));
    await settle();
    expect(setup.captureCharFrame()).toContain("// A comment");
    expect(weakTexts()).toEqual([]);
  });

  it.each(["navigation", "editor"] as const)("have enough contrast in changes, also selected ones, with the focus on the %s", async (focused) => {
    const lines = fs.readFileSync(file, "utf8").split("\n").map((text, i) => ({ text, kind: i < 3 ? "removed" as const : i < 8 ? "added" as const : "same" as const, before: i, after: i }));
    act(() => {
      useFocusStore.setState({ focused });
      useEditorStore.getState().openChanges({ group: "unstaged", file, path: "colors.ts" });
    });
    const tab = useEditorStore.getState().activePath!;
    await settle();
    // To git, the whole file is new. This only lasts until it is asked again, after a second.
    act(() => useEditorStore.getState().setDiff(tab, { lines, note: "" }));
    await settle(50);
    expect(setup.captureCharFrame()).toContain("// A comment");
    expect(weakTexts()).toEqual([]);
    const row = setup.captureCharFrame().split("\n").findIndex((line) => line.includes("// A comment"));
    await setup.mockMouse.drag(70, row, 75, row + 5);
    await settle(50);
    expect(weakTexts()).toEqual([]);
  });

  it("have enough contrast in selected text", async () => {
    act(() => useFocusStore.setState({ focused: "editor" }));
    await settle();
    const row = setup.captureCharFrame().split("\n").findIndex((line) => line.includes("// A comment"));
    const x = setup.captureCharFrame().split("\n")[row].indexOf("// A comment");
    const colorsAt = () => JSON.stringify(setup.captureSpans().lines[row].spans.filter(({ text }) => text.includes("comment")).map(({ fg, bg }) => [rgbToHex(fg), rgbToHex(bg)]));
    const before = colorsAt();
    await setup.mockMouse.drag(x, row, x + 20, row + 2);
    await settle();
    expect(colorsAt()).not.toBe(before);
    expect(weakTexts()).toEqual([]);
  });
});
