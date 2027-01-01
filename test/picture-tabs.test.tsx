import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { ScrollBarRenderable, type ImageRenderable, type Renderable } from "@opentui/core";
import { createRoot } from "@opentui/react";
import { createTestRenderer, type TestRendererSetup } from "@opentui/core/testing";
import { CodeTreeView } from "../src/app/CodeTreeView";
import { useFocusStore } from "../src/app/focus-store";
import { runTextCommand } from "../src/app/text-commands";
import { useEditorStore } from "../src/editor/editor-store";
import { moveTabs } from "../src/editor/move-tabs";
import { unsavedPaths } from "../src/editor/save-tabs";
import { useTreeStore } from "../src/file-tree/tree-store";
import { useOverlayStore } from "../src/shared/overlay-store";
import { createTempProject } from "./utils/temp-project";
import { pngFile } from "./utils/picture-files";

const TREE_WIDTH = 48;
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20" fill="#f00"/></svg>\n';

describe("Pictures in tabs", () => {
  const project = createTempProject();
  const [photo, logo, text, broken] = ["photo.png", "logo.svg", "long.ts", "broken.webp"].map((name) => path.join(project, name));
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  const editor = () => useEditorStore.getState();
  const settle = async () => {
    await Bun.sleep(150);
    await setup.flush();
  };
  const run = async (action: () => void) => {
    action();
    await settle();
  };
  const lines = () => setup.captureCharFrame().split("\n").map((line) => line.slice(TREE_WIDTH));
  const shown = () => lines().join("\n");
  const click = async (label: string) => {
    const y = lines().findIndex((line) => line.includes(label));
    expect(y, label).toBeGreaterThanOrEqual(0);
    await setup.mockMouse.click(TREE_WIDTH + lines()[y].indexOf(label), y);
    await settle();
  };
  const all = (element: Renderable): Renderable[] => [element, ...element.getChildren().flatMap(all)];
  /** The large picture, not the icons. */
  const picture = () =>
    all(setup.renderer.root).find(
      (element): element is ImageRenderable => element.constructor.name.startsWith("Image") && element.height > 2 && element.x >= TREE_WIDTH,
    );

  beforeEach(async () => {
    fs.writeFileSync(photo, await pngFile(1600, 1200));
    fs.writeFileSync(logo, SVG);
    fs.writeFileSync(text, "const a = 1;\n".repeat(100));
    fs.writeFileSync(broken, "no picture");
    // The pictures load on their own, outside of any action of a test.
    globalThis.IS_REACT_ACT_ENVIRONMENT = false;
    editor().closeAll();
    useTreeStore.getState().openFolder(project);
    useFocusStore.setState({ focused: "editor" });
    setup = await createTestRenderer({ width: 130, height: 30, kittyKeyboard: true });
    root = createRoot(setup.renderer);
    root.render(<CodeTreeView />);
    await settle();
  });
  afterEach(() => {
    root.unmount();
    setup.renderer.destroy();
    fs.rmSync(path.join(project, "photo.txt"), { force: true });
  });
  afterAll(() => {
    editor().closeAll();
    useTreeStore.getState().openFolder(process.cwd());
    fs.rmSync(project, { recursive: true, force: true });
  });

  it("shows the picture and what it is, and no text", async () => {
    await run(() => editor().open(photo));
    expect(shown()).toContain("1600 × 1200  PNG");
    expect(shown()).toContain("fit");
    expect(shown()).not.toContain("edit text");
    expect(picture()?.image?.width).toBe(1600);
  });

  it("zooms with the buttons, scrolls with the wheel, and fits again", async () => {
    await run(() => editor().open(photo));
    const before = /(\d+)%/.exec(shown())![1];
    const size = { width: picture()!.width, height: picture()!.height };
    for (let i = 0; i < 9; i++) await click(" + ");
    expect(Number(/(\d+)%/.exec(shown())![1])).toBeGreaterThan(Number(before));
    expect(shown()).toContain("▶");
    const middle = picture()!.crop!;
    await setup.mockMouse.scroll(TREE_WIDTH + 30, 15, "down");
    await settle();
    expect(picture()!.crop!.top).toBeGreaterThan(middle.top);
    expect(picture()!.crop!.left).toBe(middle.left);
    await setup.mockMouse.scroll(TREE_WIDTH + 30, 15, "up", { modifiers: { shift: true } });
    await settle();
    expect(picture()!.crop!.left).toBeLessThan(middle.left);

    const scrolled = picture()!.crop!;
    await run(() => editor().open(text));
    await run(() => editor().activate(photo));
    expect(picture()!.crop).toEqual(scrolled);

    await click("fit");
    expect({ width: picture()!.width, height: picture()!.height }).toEqual(size);
    expect(shown()).not.toContain("▶");
  });

  describe("when it is larger than the panel", () => {
    const zoomIn = async () => {
      await run(() => editor().open(photo));
      await run(() => editor().setPicture(photo, { zoom: 2 }));
    };
    const top = () => picture()!.crop!.top;
    const bar = (orientation: string) =>
      all(setup.renderer.root).find(
        (element): element is ScrollBarRenderable =>
          element instanceof ScrollBarRenderable && element.visible && element.orientation === orientation && element.x >= TREE_WIDTH,
      )!;

    it("scrolls by every turn of the wheel, also if many come at once", async () => {
      await zoomIn();
      const [start, rows] = [top(), picture()!.height];
      for (let i = 0; i < 6; i++) void setup.mockMouse.scroll(TREE_WIDTH + 30, 15, "down");
      await settle();
      const pixelsPerRow = picture()!.crop!.height / rows;
      expect(top() - start).toBeWithin(11 * pixelsPerRow, 13 * pixelsPerRow);
    });

    it("scrolls by dragging the scrollbars, and with their arrows", async () => {
      await zoomIn();
      const { slider, endArrow } = bar("vertical");
      const [x, y] = [slider.x, slider.y + Math.floor(slider.height / 2)];
      const start = top();
      await setup.mockMouse.drag(x, y, x, y + 4);
      await settle();
      const dragged = top();
      expect(dragged).toBeGreaterThan(start);
      await setup.mockMouse.click(endArrow.x, endArrow.y);
      await settle();
      expect(top()).toBeGreaterThan(dragged);

      const left = picture()!.crop!.left;
      const across = bar("horizontal").slider;
      const middle = across.x + Math.floor(across.width / 2);
      await setup.mockMouse.drag(middle, across.y, middle - 8, across.y);
      await settle();
      expect(picture()!.crop!.left).toBeLessThan(left);
    });
  });

  it("never changes or saves the file, whatever is typed or pasted", async () => {
    await run(() => editor().open(photo));
    await setup.mockInput.typeText("abc");
    await setup.mockInput.pasteBracketedText("pasted");
    expect(runTextCommand(setup.renderer, "paste")).toBe(false);
    await settle();
    expect(editor().tabs[0].content).toBe("");
    expect(unsavedPaths()).toEqual([]);
  });

  it("keeps the scroll position of a text while a picture is shown", async () => {
    await run(() => editor().open(text));
    for (let i = 0; i < 5; i++) await setup.mockMouse.scroll(TREE_WIDTH + 30, 15, "down");
    await settle();
    const before = shown();
    await run(() => editor().open(photo));
    expect(shown()).not.toContain("const a");
    await run(() => editor().close(photo));
    expect(shown().split("\n").slice(3)).toEqual(before.split("\n").slice(3));
  });

  it("switches an SVG to its text and back, with unsaved changes in the picture", async () => {
    await run(() => editor().open(logo));
    expect(shown()).toContain("40 × 20  SVG");
    await click("edit text");
    expect(shown()).toContain("<svg xmlns");
    expect(picture() === undefined).toBe(true);
    await run(() =>
      editor().setContent(logo, SVG.replace('width="40"', 'width="80"'), { index: 0, before: { row: 0, col: 0 }, after: { row: 0, col: 0 } }),
    );
    await click("show picture");
    expect(shown()).toContain("80 × 20  SVG");
    expect(unsavedPaths()).toEqual([logo]);
    await run(() => editor().stepHistory("undo"));
    expect(shown()).toContain("40 × 20  SVG");
  });

  it("shows the text of an SVG for a search result", async () => {
    await run(() => editor().openAt(logo, { line: 0, character: 5 }, 5));
    expect(shown()).toContain("<svg xmlns");
    expect(shown()).toContain("show picture");
  });

  it("says why there is no picture", async () => {
    await run(() => editor().open(broken));
    expect(shown()).toContain("This file is not a picture");
    await run(() => editor().open(photo));
    expect(shown()).not.toContain("This file is not a picture");
  });

  it("reads a file again when a rename makes it a text or a picture", async () => {
    await run(() => editor().open(photo));
    const renamed = path.join(project, "photo.txt");
    fs.writeFileSync(renamed, "only text");
    await run(() => moveTabs(photo, renamed));
    expect(shown()).toContain("only text");
    await run(() => moveTabs(renamed, photo));
    expect(shown()).toContain("1600 × 1200  PNG");
  });

  it("gets its shape right when only the size of a cell changes", async () => {
    await run(() => editor().open(photo));
    // Not public, so an update of OpenTUI could remove it.
    expect("queryPixelResolution" in setup.renderer).toBe(true);
    let resolution = { width: 0, height: 0 };
    // The headless renderer never asks its terminal.
    Object.defineProperties(setup.renderer, {
      resolution: { get: () => resolution },
      queryPixelResolution: {
        value: () => setup.renderer.stdin.emit("data", Buffer.from(`\x1b[4;${resolution.height};${resolution.width}t`)),
      },
    });
    const report = async (width: number, height: number) => {
      resolution = { width: width * 130, height: height * 30 };
      process.emit("SIGWINCH", "SIGWINCH");
      await settle();
    };
    for (const [width, height] of [[8, 16], [10, 24], [20, 44]]) {
      await report(width, height);
      const shape = (picture()!.width * width) / (picture()!.height * height);
      expect(Math.abs(shape / (4 / 3) - 1)).toBeLessThan(0.03);
    }
  });

  it("darkens the picture behind a menu", async () => {
    await run(() => editor().open(photo));
    const bright = picture()!.image!.raw().data[0];
    await run(() => useOverlayStore.setState({ overlays: [setup.renderer.root as never] }));
    expect(picture()!.image!.raw().data[0]).toBeLessThan(bright * 0.8);
    await run(() => useOverlayStore.setState({ overlays: [] }));
    expect(picture()!.image!.raw().data[0]).toBe(bright);
  });
});
