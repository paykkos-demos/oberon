import { afterAll, afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { createRoot } from "@opentui/react";
import type { TestRendererSetup } from "@opentui/core/testing";
import { useAgentStore } from "../src/agent/agent-store";
import { App } from "../src/app/App";
import { restorePointer } from "../src/app/show-pointer";
import { useNavigationWidthStore } from "../src/app/navigation-width-store";
import { useViewStore } from "../src/app/view-store";
import { useEditorStore } from "../src/editor/editor-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { useNavigationStore } from "../src/navigation/navigation-store";
import { NEW_SEARCH, useSearchStore } from "../src/search/search-store";
import { DEFAULT_NAVIGATION_WIDTH } from "../src/shared/layout";
import { createAppRenderer } from "./utils/app-renderer";
import { createTempProject } from "./utils/temp-project";

describe("mouse pointer", () => {
  const project = createTempProject();
  const long = path.join(project, "long.ts");
  fs.writeFileSync(long, Array.from({ length: 200 }, (_, i) => `const line${i} = ${i};`).join("\n"));
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;
  let pointer: string;

  const settle = async () => {
    await Bun.sleep(110);
    await setup.flush();
  };
  const lines = () => setup.captureCharFrame().split("\n");
  const find = (text: string, from = 0) => {
    const y = lines().findIndex((line) => line.indexOf(text, from) >= 0);
    expect(y).toBeGreaterThanOrEqual(0);
    return { x: lines()[y].indexOf(text, from), y };
  };
  const over = async ({ x, y }: { x: number; y: number }) => {
    await setup.mockMouse.moveTo(x, y);
    await settle();
    return pointer;
  };
  const inEditor = (text: string) => find(text, DEFAULT_NAVIGATION_WIDTH + 2);

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    useEditorStore.getState().closeAll();
    useTreeStore.getState().openFolder(project);
    useNavigationStore.setState({ activeTab: "files" });
    useViewStore.setState({ view: "code-tree" });
    useEditorStore.getState().open(long);
    setup = await createAppRenderer({ width: 120, height: 24 });
    pointer = "default";
    setup.renderer.setMousePointer = (style) => {
      pointer = style;
    };
    root = createRoot(setup.renderer);
    act(() => root.render(<App onExit={() => {}} />));
    await settle();
  });
  afterEach(() => {
    act(() => root.unmount());
    setup.renderer.destroy();
    useNavigationWidthStore.setState({ navigationWidth: DEFAULT_NAVIGATION_WIDTH });
    useEditorStore.getState().closeAll();
  });
  afterAll(() => useTreeStore.getState().openFolder(process.cwd()));

  it("is a hand over what can be clicked, and an arrow over file rows", async () => {
    expect(await over(find("File"))).toBe("pointer");
    expect(await over(find("README.md"))).toBe("default");
    expect(await over(find("alpha"))).toBe("default");
    expect(await over(find("▸"))).toBe("pointer");
    expect(await over({ x: 4, y: 3 })).toBe("pointer");
    expect(await over(inEditor("long.ts"))).toBe("pointer");
    expect(await over({ x: 60, y: 0 })).toBe("default");
    act(() => useNavigationStore.setState({ activeTab: "version-control" }));
    await settle();
    await settle();
    expect(await over(find("Changes"))).toBe("pointer");
    const row = lines().findIndex((line) => line.slice(0, DEFAULT_NAVIGATION_WIDTH).includes("long.ts"));
    expect(row).toBeGreaterThan(0);
    expect(await over({ x: 16, y: row })).toBe("default");
  });

  it("is a text cursor in the text, but not on the frame, the tabs or the scrollbar's track", async () => {
    const text = inEditor("const line3");
    expect(await over(text)).toBe("text");
    expect(await over({ x: text.x - 3, y: text.y })).toBe("text");
    expect(await over({ x: 119, y: text.y })).toBe("default");
    expect(await over(inEditor("code editor"))).toBe("default");
    const arrow = inEditor("▼");
    expect(await over(arrow)).toBe("pointer");
    expect(await over({ x: arrow.x, y: arrow.y - 2 })).toBe("default");
    expect(await over({ x: arrow.x, y: inEditor("▲").y + 1 })).toBe("pointer");
  });

  it("is a resize pointer on the borders between the panels, and stays one during a drag", async () => {
    expect(await over({ x: DEFAULT_NAVIGATION_WIDTH - 1, y: 10 })).toBe("ew-resize");
    expect(await over({ x: DEFAULT_NAVIGATION_WIDTH, y: 10 })).toBe("ew-resize");
    await setup.mockMouse.pressDown(DEFAULT_NAVIGATION_WIDTH, 10);
    await setup.mockMouse.emitMouseEvent("drag", 60, 10);
    await settle();
    expect(pointer).toBe("ew-resize");
    await setup.mockMouse.release(DEFAULT_NAVIGATION_WIDTH, 10);
    await settle();
    expect(await over({ x: 80, y: 10 })).toBe("text");
  });

  it("points up and down on the borders in agent mode, and is a text cursor in the input", async () => {
    const { connect } = useAgentStore.getState();
    act(() => {
      useAgentStore.setState({ connect: () => Promise.resolve() });
      useNavigationStore.setState({ activeTab: "agent" });
    });
    await settle();
    const top = lines().findIndex((line) => line.includes(" input "));
    expect(await over({ x: 80, y: top - 1 })).toBe("ns-resize");
    expect(await over({ x: 80, y: top + 2 })).toBe("text");
    expect(await over({ x: 80, y: top - 5 })).toBe("default");
    act(() => {
      useNavigationStore.setState({ activeTab: "files" });
      useAgentStore.setState({ connect });
    });
  });

  it("is a text cursor in the search fields, and a hand on their buttons and the results", async () => {
    act(() => {
      useNavigationStore.setState({ activeTab: "search" });
      useSearchStore.getState().setOptions({ query: "line3" });
    });
    for (let i = 0; i < 20 && !lines().some((line) => line.includes("1 result")); i++) await settle();
    expect(await over(find("Search"))).toBe("default");
    expect(await over({ x: find("Search").x + 2, y: find("Search").y + 1 })).toBe("text");
    expect(await over(find("Aa"))).toBe("pointer");
    expect(await over(find("···"))).toBe("pointer");
    expect(await over({ x: find(" ▾ ").x + 1, y: find(" ▾ ").y })).toBe("pointer");
    expect(await over({ x: find(" ▾ ").x + 5, y: find(" ▾ ").y + 1 })).toBe("pointer");
    act(() => useSearchStore.setState(NEW_SEARCH));
  });

  it("is a hand on menu entries only while a menu is open", async () => {
    const text = inEditor("const line9");
    await setup.mockMouse.click(3, 0);
    await settle();
    expect(await over(find("Open Folder"))).toBe("pointer");
    expect(await over(text)).toBe("default");
    act(() => setup.mockInput.pressEscape());
    await settle();
    expect(await over({ x: text.x + 1, y: text.y })).toBe("text");
  });

  it("is a hand on the welcome screen's folders, and on its button once it works", async () => {
    act(() => useViewStore.setState({ view: "welcome" }));
    await settle();
    expect(await over(find("Continue"))).toBe("default");
    expect(await over(find("Current folder"))).toBe("pointer");
    act(() => setup.mockInput.pressArrow("down"));
    await settle();
    expect(await over(find("Continue"))).toBe("pointer");
    expect(await over({ x: 0, y: 0 })).toBe("default");
  });

  it("uses the names that iTerm2 knows, between two frames", async () => {
    const written: unknown[] = [];
    const write = spyOn(process.stdout, "write").mockImplementation((data) => written.push(data) > 0);
    process.env.TERM_PROGRAM = "iTerm.app";
    try {
      await over(find("File"));
      await over(inEditor("const line3"));
      restorePointer();
    } finally {
      delete process.env.TERM_PROGRAM;
      write.mockRestore();
    }
    expect(written).toEqual(["hand2", "xterm", ""].map((name) => `\x1b]22;${name}\x1b\\`));
  });
});
