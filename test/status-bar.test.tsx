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
import { closeBranchPicker } from "../src/app/pick-branch";
import { StatusBar } from "../src/app/StatusBar";
import { shortPath } from "../src/shared/short-path";
import { useTreeStore } from "../src/file-tree/tree-store";
import { App } from "../src/app/App";
import { useViewStore } from "../src/app/view-store";
import { useBranchPickerStore } from "../src/version-control/branch-picker-store";
import { GIT_ERROR_DELAY_MS } from "../src/version-control/use-git-errors";
import { fakeCommands } from "./utils/fake-commands";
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

  it("names the folder outside a repository, and shortens a long one", async () => {
    const plain = fs.mkdtempSync(path.join(os.tmpdir(), "oberon-plain-"));
    act(() => useTreeStore.getState().openFolder(plain));
    await waitFor(() => lastRow().includes("no git"));
    expect(lastRow().trim()).toBe(`${plain} no git repository`);
    expect(lines()[18]).toMatch(/^╰─+╯ ╰─+╯$/);

    const long = path.join(plain, "a".repeat(100));
    fs.mkdirSync(long);
    act(() => useTreeStore.getState().openFolder(long));
    await waitFor(() => lastRow().includes("aaa"));
    expect(lastRow()).toMatch(/\.{3}.* no git repository {2}$/);
  });

  it("stays empty until git has answered", async () => {
    const firstRow = () => setup.captureCharFrame().split("\n")[0].trim();
    act(() => root.render(<StatusBar branch={null} folder="/work" error={null} isRead={false} onBranch={() => {}} />));
    await setup.flush();
    expect(firstRow()).toBe("");
    act(() => root.render(<StatusBar branch={null} folder="/work" error={null} isRead onBranch={() => {}} />));
    await setup.flush();
    expect(firstRow()).toBe("/work no git repository");
  });

  it("shows a failure of git once in a modal, and says so in the bar", async () => {
    act(() => root.render(<App onExit={() => {}} />));
    act(() => useViewStore.setState({ view: "code-tree" }));
    const commands = fakeCommands(["git"], "echo 'xcrun: error: broken' >&2; exit 1");
    try {
      const isShown = () => setup.captureCharFrame().includes("xcrun: error: broken");
      const isInBar = () => /~?\S* git error *$/m.test(setup.captureCharFrame());
      await waitFor(isInBar);
      expect(isInBar()).toBe(true);
      expect(isShown()).toBe(false);
      await waitFor(isShown);
      const row = lines().findIndex((line) => line.includes("OK"));
      expect(row).toBeGreaterThan(0);
      await setup.mockMouse.click(lines()[row].indexOf("OK"), row);
      await setup.flush();
      expect(isShown()).toBe(false);
      await Bun.sleep(GIT_ERROR_DELAY_MS + 300);
      await setup.flush();
      expect(isShown()).toBe(false);
      expect(isInBar()).toBe(true);
    } finally {
      commands.restore();
    }
  }, 15000);

  it("writes the home folder as ~", () => {
    expect(["/home/me", "/home/me/code", "/home/meg", "/"].map((folder) => shortPath(folder, "/home/me"))).toEqual([
      "~",
      "~/code",
      "/home/meg",
      "/",
    ]);
  });

  it("does not take the focus on a click", async () => {
    act(() => useFocusStore.setState({ focused: "editor" }));
    await setup.mockMouse.click(6, 19);
    await setup.flush();
    expect(useFocusStore.getState().focused).toBe("editor");
    expect(useBranchPickerStore.getState().isOpen).toBe(true);
    act(closeBranchPicker);
  });
});
