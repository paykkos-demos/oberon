import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { ImageRenderable, NativeImage, type Renderable } from "@opentui/core";
import { MouseButtons, type MouseButton, type TestRendererSetup } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { App } from "../src/app/App";
import { useFocusStore } from "../src/app/focus-store";
import { useViewStore } from "../src/app/view-store";
import { useEditorStore } from "../src/editor/editor-store";
import { useInfoStore } from "../src/file-tree/info-store";
import { useSelectionStore } from "../src/file-tree/selection-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { iconPng } from "../src/icons";
import { navigationIcons } from "../src/icons/navigation-icons";
import { useContextMenuStore } from "../src/menus/context-menu-store";
import { useNavigationStore } from "../src/navigation/navigation-store";
import { palette } from "../src/shared/theme";
import { createAppRenderer } from "./utils/app-renderer";
import { pngFile } from "./utils/picture-files";
import { createTempProject } from "./utils/temp-project";

describe("The info modal", () => {
  let project: string;
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  const at = (name: string) => path.join(project, name);
  const settle = async (ms = 60) => {
    await Bun.sleep(ms);
    await setup.flush();
  };
  const run = async (action: () => void) => {
    act(action);
    await settle();
  };
  const frame = () => setup.captureCharFrame();
  const click = async (text: string, button: MouseButton = MouseButtons.LEFT) => {
    const lines = frame().split("\n");
    const y = lines.findLastIndex((line) => line.includes(text));
    expect([text, y >= 0]).toEqual([text, true]);
    await setup.mockMouse.click(lines[y].lastIndexOf(text), y, button);
    await settle();
  };
  const info = () => useInfoStore.getState();
  const menuIds = () => useContextMenuStore.getState().items.map((item) => item.id);
  const showInfo = async (row: string) => {
    await click(row, MouseButtons.RIGHT);
    await click("Info");
    for (let i = 0; i < 40 && !info().isComplete; i++) await settle();
    await settle();
  };
  const images = (element: Renderable = setup.renderer.root): ImageRenderable[] =>
    element.getChildren().flatMap((child) => [...(child instanceof ImageRenderable ? [child] : []), ...images(child)]);
  /** The modal comes after the app. */
  const icon = () => images().at(-1)!;

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    project = createTempProject();
    fs.writeFileSync(at("wide.png"), await pngFile(8, 4));
    useEditorStore.getState().closeAll();
    useTreeStore.getState().openFolder(project);
    useSelectionStore.setState({ selected: new Set(), cursor: null, anchor: null });
    useNavigationStore.setState({ activeTab: "files", lastTab: "files" });
    useFocusStore.setState({ focused: "navigation" });
    useViewStore.setState({ view: "code-tree" });
    setup = await createAppRenderer({ width: 110, height: 30, exitOnCtrlC: false });
    root = createRoot(setup.renderer);
    await run(() => root.render(<App onExit={() => {}} />));
  });
  afterEach(() => {
    act(() => {
      useContextMenuStore.getState().closeMenu();
      info().close();
      root.unmount();
    });
    setup.renderer.destroy();
    useTreeStore.getState().openFolder(process.cwd());
    fs.rmSync(project, { recursive: true });
  });
  afterAll(() => useEditorStore.getState().closeAll());

  it("shows a file, and only its button closes it, by a click or a key", async () => {
    await showInfo("b.ts");
    for (const text of ["file info", "TypeScript file", "Location", "13 bytes", "Changed", "Permissions"]) expect(frame()).toContain(text);
    await setup.mockMouse.click(1, 28);
    await settle();
    expect(info().target).toBe(at("b.ts"));
    await click("Close");
    expect(info().target).toBeNull();
    expect(frame()).not.toContain("file info");
    for (const key of ["\r", "\x1b"]) {
      await showInfo("b.ts");
      setup.renderer.stdin.emit("data", Buffer.from(key));
      await settle(90);
      expect(info().target).toBeNull();
    }
  });

  it("adds up a folder, also the open one", async () => {
    await showInfo("alpha");
    for (const text of ["folder info", "26 bytes", "2 files, 1 folder"]) expect(frame()).toContain(text);
    await click("Close");
    await showInfo(path.basename(project));
    expect(info().target).toBe(project);
    expect(info().content!.files).toBeGreaterThan(7);
  });

  it("shows the size of a picture", async () => {
    await showInfo("wide.png");
    await settle(200);
    expect(frame()).toContain("PNG picture");
    expect(frame()).toContain("8 × 4 pixels");
  });

  it("is only offered for a single item", async () => {
    await run(() => useSelectionStore.setState({ selected: new Set([at("b.ts"), at("README.md")]) }));
    await click("b.ts", MouseButtons.RIGHT);
    expect(menuIds()).toEqual(["open", "delete", "move"]);
  });

  it("draws the icon as large as those of the navigation panel, and not dimmed", async () => {
    await showInfo("alpha");
    expect([icon().width, icon().height]).toEqual([6, 4]);
    const { scale } = navigationIcons.files;
    const bright = iconPng("folder", 80, { background: palette.panel, aspect: 60 / 80, scale: (scale * 3) / 4, brightness: 1 })!;
    expect(icon().source).toBe(bright);
    const image = await NativeImage.load(bright);
    expect([...image.raw().data.slice(0, 3)]).toEqual([0x16, 0x16, 0x1e]);
    image.dispose();
  });

  it("has the icon, and the name with the type, around the same middle", async () => {
    await showInfo("alpha");
    const lines = frame().split("\n");
    const name = lines.findIndex((line) => line.includes("  alpha  ") && !line.includes("▸"));
    const top = lines.findIndex((line) => line.includes("folder info"));
    // One empty row below the frame, like in the other modals.
    expect(name).toBe(top + 2);
    expect(lines[name + 1]).toContain("Folder");
    const middle = icon().y - 1 + icon().height / 2;
    expect(middle).toBe(name + 1);
  });

  it("shows the contributors after a click, and hides them again", async () => {
    await showInfo("b.ts");
    expect(frame()).toContain("▸ Contributors");
    await click("Contributors");
    await settle(300);
    expect(frame()).toContain("▾ Contributors");
    expect(frame()).toContain("No commits yet.");
    await click("Contributors");
    expect(frame()).not.toContain("No commits yet.");
    for (let i = 0; i < 9; i++) {
      const as = ["-c", `user.name=Person ${i}`, "-c", "user.email=p@example.com"];
      spawnSync("git", ["add", "b.ts"], { cwd: project });
      spawnSync("git", [...as, "commit", "-qm", "x", "--allow-empty"], { cwd: project });
      fs.appendFileSync(at("b.ts"), "// more\n");
    }
    await click("Contributors");
    await settle(400);
    expect(frame()).toMatch(/Person \d\s+1 commit\s+last \d+ \w+ \d{4}/);
    // The others are reached by scrolling. Without a horizontal bar, its row shows one more.
    expect(frame().match(/Person \d/g)).toHaveLength(7);
    await click("Close");
    await showInfo("b.ts");
    expect(frame()).toContain("▸ Contributors");
  });

  it("keeps its button in a low window with contributors", async () => {
    setup.resize(60, 20);
    await settle();
    await showInfo("b.ts");
    await click("Contributors");
    await settle(300);
    for (const text of ["b.ts", "▾ Contributors", "No commits yet.", "Close"]) expect(frame()).toContain(text);
  });

  it("says that an item is gone", async () => {
    await run(() => void info().show(at("gone.ts")));
    expect(frame()).toContain("This item no longer exists.");
    await click("Close");
    expect(info().target).toBeNull();
  });

  it("fits into a low window", async () => {
    setup.resize(60, 20);
    await settle();
    await showInfo("alpha");
    for (const text of ["Folder", "Location", "Permissions", "Close"]) expect(frame()).toContain(text);
  });
});
