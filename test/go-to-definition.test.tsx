import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { createRoot } from "@opentui/react";
import { createTestRenderer, type TestRendererSetup } from "@opentui/core/testing";
import { CodeTreeView } from "../src/app/CodeTreeView";
import { useFocusStore } from "../src/app/focus-store";
import { useEditorStore } from "../src/editor/editor-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { stopLanguageServer } from "../src/language/shared-server";
import { createTempProject } from "./utils/temp-project";

describe("Go to definition in the app", () => {
  const project = createTempProject();
  const main = path.join(project, "main.ts");
  const library = path.join(project, "alpha/library.ts");
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  fs.writeFileSync(main, 'import { far } from "./alpha/library";\n\nfar();\n');
  fs.writeFileSync(library, `${"// filler\n".repeat(80)}export function far() {}\n`);

  const settle = async (ms = 150) => {
    await Bun.sleep(ms);
    await setup.flush();
  };
  const state = () => useEditorStore.getState();

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    state().closeAll();
    useTreeStore.getState().openFolder(project);
    useFocusStore.setState({ focused: "navigation" });
    state().open(main);
    setup = await createTestRenderer({ width: 100, height: 30, kittyKeyboard: true });
    root = createRoot(setup.renderer);
    act(() => root.render(<CodeTreeView />));
    await settle();
  });
  afterEach(() => {
    act(() => root.unmount());
    setup.renderer.destroy();
  });
  afterAll(() => {
    stopLanguageServer();
    state().closeAll();
    useTreeStore.getState().openFolder(process.cwd());
  });

  const ctrlClick = async (text: string) => {
    const lines = setup.captureCharFrame().split("\n");
    const y = lines.findIndex((line) => line.includes(text));
    expect(y).toBeGreaterThanOrEqual(0);
    await setup.mockMouse.click(lines[y].indexOf(text) + 1, y, 0, { modifiers: { ctrl: true } });
  };
  const waitForTab = async (file: string) => {
    for (let i = 0; i < 50 && state().activePath !== file; i++) await settle(100);
    await settle();
    expect(state().activePath).toBe(file);
  };

  it("shows the definition of a name that the pointer rests on", async () => {
    const lines = setup.captureCharFrame().split("\n");
    const y = lines.findIndex((line) => line.includes("far();"));
    await setup.mockMouse.moveTo(lines[y].indexOf("far();") + 1, y);
    const isShown = () => setup.captureCharFrame().includes("function far(): void");
    for (let i = 0; i < 30 && !isShown(); i++) await settle(100);
    expect(isShown()).toBe(true);
  });

  it("opens the other file once, at the definition", async () => {
    await ctrlClick("far();");
    await waitForTab(library);
    expect(setup.captureCharFrame()).toContain("export function far()");
    expect(useFocusStore.getState().focused).toBe("editor");
    expect(state().peekPath).toBe(library);
    await setup.mockInput.typeText("X");
    await settle();
    expect(state().tabs.find((tab) => tab.path === library)?.content).toContain("export function Xfar()");
    expect(state().peekPath).toBeNull();

    act(() => state().close(library));
    act(() => state().open(library));
    act(() => state().activate(main));
    await settle();
    await ctrlClick("far();");
    await waitForTab(library);
    expect(state().tabs.map((tab) => tab.name)).toEqual(["main.ts", "library.ts"]);
    expect(setup.captureCharFrame()).toContain("export function far()");
    expect(state().reveal).toBeNull();
  });
});
