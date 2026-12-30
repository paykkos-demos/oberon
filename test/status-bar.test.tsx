import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { act } from "react";
import { createRoot } from "@opentui/react";
import { createTestRenderer, type TestRendererSetup } from "@opentui/core/testing";
import { CodeTreeView } from "../src/app/CodeTreeView";
import { useFocusStore } from "../src/app/focus-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { createTempProject } from "./utils/temp-project";

describe("StatusBar", () => {
  const project = createTempProject();
  const switchTo = (branch: string) => spawnSync("git", ["checkout", "-qB", branch], { cwd: project });
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  const lines = () => setup.captureCharFrame().trimEnd().split("\n");
  const lastRow = () => setup.captureCharFrame().split("\n")[19];
  const waitFor = async (isReady: () => boolean) => {
    for (let i = 0; i < 40 && !isReady(); i++) {
      await Bun.sleep(50);
      await setup.flush();
    }
  };

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    switchTo("feat/one");
    useTreeStore.getState().openFolder(project);
    useFocusStore.setState({ focused: "navigation" });
    setup = await createTestRenderer({ width: 100, height: 20 });
    root = createRoot(setup.renderer);
    act(() => root.render(<CodeTreeView />));
    await waitFor(() => lastRow().includes("feat/one"));
  });
  afterEach(() => {
    act(() => root.unmount());
    setup.renderer.destroy();
  });
  afterAll(() => useTreeStore.getState().openFolder(process.cwd()));

  it("shows the branch in one row below both panels, and follows a switch", async () => {
    expect(lastRow()).toEndWith(`feat/one${" ".repeat(100 - lastRow().indexOf("feat/one") - 8)}`);
    expect(lines()[18]).toMatch(/^╰─+╯ ╰─+╯$/);
    switchTo("feat/two");
    await waitFor(() => lastRow().includes("feat/two"));
    expect(lastRow()).toContain("feat/two");
    expect(lastRow()).not.toContain("feat/one");
  });

  it("stays empty outside a repository", async () => {
    act(() => useTreeStore.getState().openFolder(fs.mkdtempSync(path.join(os.tmpdir(), "oberon-plain-"))));
    await waitFor(() => lastRow().trim() === "");
    expect(lastRow().trim()).toBe("");
    expect(lines()[18]).toMatch(/^╰─+╯ ╰─+╯$/);
  });

  it("does not take the focus on a click", async () => {
    act(() => useFocusStore.setState({ focused: "editor" }));
    await setup.mockMouse.click(6, 19);
    await setup.flush();
    expect(useFocusStore.getState().focused).toBe("editor");
  });
});
