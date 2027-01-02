import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import { act } from "react";
import { createRoot } from "@opentui/react";
import { createTestRenderer, type TestRendererSetup } from "@opentui/core/testing";
import { App } from "../src/app/App";
import { useNavigationWidthStore } from "../src/app/navigation-width-store";
import { useViewStore } from "../src/app/view-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { useContextMenuStore } from "../src/menus/context-menu-store";
import { useMenuBarStore } from "../src/menus/menu-bar-store";
import { useNavigationStore } from "../src/navigation/navigation-store";
import { useErrorStore } from "../src/shared/error-store";
import { DEFAULT_NAVIGATION_WIDTH } from "../src/shared/layout";
import { createTempProject } from "./utils/temp-project";

const WIDTH = 100;
const HEIGHT = 30;

describe("the margin around the app", () => {
  const project = createTempProject();
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  const rows = () => setup.captureCharFrame().split("\n").slice(0, -1);
  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      await Bun.sleep(20);
      await setup.flush();
    }
  };
  /** Whether the outermost rows and columns are empty, and something is right inside them. */
  const expectMargin = () => {
    const frame = rows();
    const edges = [frame[0], frame.at(-1)!, ...frame.map((row) => row[0]), ...frame.map((row) => row.at(-1)!)];
    expect(edges.join("").trim()).toBe("");
    expect(frame.some((row) => row[1] !== " ")).toBe(true);
    expect(frame.some((row) => row.at(-2) !== " ")).toBe(true);
  };

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    useTreeStore.getState().openFolder(project);
    useNavigationStore.setState({ activeTab: "files" });
    useViewStore.setState({ view: "code-tree" });
    setup = await createTestRenderer({ width: WIDTH, height: HEIGHT });
    root = createRoot(setup.renderer);
    act(() => root.render(<App onExit={() => {}} />));
    await settle();
  });
  afterEach(() => {
    act(() => {
      useContextMenuStore.getState().closeMenu();
      useMenuBarStore.getState().closeMenu();
      useErrorStore.getState().closeError();
      root.unmount();
    });
    setup.renderer.destroy();
    useNavigationWidthStore.setState({ navigationWidth: DEFAULT_NAVIGATION_WIDTH });
  });
  afterAll(() => useTreeStore.getState().openFolder(process.cwd()));

  it("is one empty cell on every side, also after a resize", async () => {
    expectMargin();
    expect(rows()[1]).toMatch(/^ {3}File/);
    expect(rows().at(-2)!.trim()).not.toBe("");
    setup.resize(80, 24);
    await settle();
    expectMargin();
  });

  it("stays empty next to menus in a corner and behind a modal", async () => {
    act(() => useContextMenuStore.getState().openMenu([project], { x: WIDTH - 1, y: HEIGHT - 1 }));
    await settle();
    expect(setup.captureCharFrame()).toContain("Open");
    expectMargin();
    act(() => useErrorStore.getState().showError({ label: "error", text: "broken" }));
    await settle();
    expect(setup.captureCharFrame()).toContain("broken");
    expectMargin();
  });

  it("closes a menu with a click", async () => {
    act(() => useMenuBarStore.getState().openMenu());
    await settle();
    await setup.mockMouse.click(0, HEIGHT - 1);
    expect(useMenuBarStore.getState().open).toBe(false);
  });

  it("does not move the borders between the panels away from the pointer", async () => {
    const bar = 1 + DEFAULT_NAVIGATION_WIDTH;
    await setup.mockMouse.drag(bar, 12, bar + 7, 12);
    expect(useNavigationWidthStore.getState().navigationWidth).toBe(DEFAULT_NAVIGATION_WIDTH + 7);
  });
});
