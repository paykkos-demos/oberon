import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import type { TestRendererSetup } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { App } from "../src/app/App";
import { useFocusStore } from "../src/app/focus-store";
import { useViewStore } from "../src/app/view-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { useNavigationStore } from "../src/navigation/navigation-store";
import { TOOLTIP_DELAY_MS } from "../src/shared/use-tooltip";
import { NO_COMMIT, useCommitStore } from "../src/version-control/commit-store";
import { createAppRenderer } from "./utils/app-renderer";
import { createTempProject } from "./utils/temp-project";

describe("The commit window", () => {
  let project: string;
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  const git = (...args: string[]) => {
    const { stdout } = spawnSync("git", args, { cwd: project, encoding: "utf8" });
    return stdout.trim();
  };
  const write = (name: string, text = "changed") => fs.writeFileSync(path.join(project, name), text);
  const store = () => useCommitStore.getState();
  const settle = async (ms = 60) => {
    await Bun.sleep(ms);
    await setup.flush();
  };
  const waitFor = async (isReady: () => boolean) => {
    for (let i = 0; i < 80 && !isReady(); i++) await settle(50);
    expect(isReady()).toBe(true);
    await settle();
  };
  const frame = () => setup.captureCharFrame();
  const find = (text: string) => {
    const lines = frame().split("\n");
    const y = lines.findLastIndex((line) => line.includes(text));
    expect([text, y >= 0]).toEqual([text, true]);
    return { x: lines[y].lastIndexOf(text), y };
  };
  const click = async (text: string) => {
    const { x, y } = find(text);
    await setup.mockMouse.click(x, y);
    await settle();
  };
  /** The button in the window, which is above the one in the panel. */
  const confirm = async () => {
    const lines = frame().split("\n");
    const y = lines.findIndex((line) => line.includes("Commit   │ │   Abort"));
    expect(y).toBeGreaterThan(0);
    await setup.mockMouse.click(lines[y].indexOf("Commit"), y);
    await settle();
  };
  const type = async (text: string) => {
    await act(() => setup.mockInput.typeText(text));
    await settle();
  };
  const press = async (key: string, modifiers = {}) => {
    act(() => setup.mockInput.pressKey(key, modifiers));
    await settle();
  };
  const open = async () => {
    await click("Commit  ");
    await waitFor(() => store().info !== null);
  };
  const lastMessage = () => git("log", "-1", "--format=%B");
  const count = () => Number(git("rev-list", "--count", "HEAD"));

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    project = createTempProject();
    for (const [name, value] of Object.entries({ "user.name": "t", "user.email": "t@example.com", "commit.gpgsign": "false" })) git("config", name, value);
    git("add", ".");
    git("commit", "-qm", "first\n\nwith a body");
    useTreeStore.getState().openFolder(project);
    useNavigationStore.setState({ activeTab: "version-control", lastTab: "version-control" });
    useFocusStore.setState({ focused: "editor" });
    useViewStore.setState({ view: "code-tree" });
    setup = await createAppRenderer({ width: 120, height: 34, kittyKeyboard: true });
    root = createRoot(setup.renderer);
    act(() => root.render(<App onExit={() => {}} />));
    await waitFor(() => frame().includes("no changes") && frame().includes("Commit"));
  });
  afterEach(() => {
    act(() => {
      useCommitStore.setState({ ...NO_COMMIT, text: "" });
      root.unmount();
    });
    setup.renderer.destroy();
    useNavigationStore.setState({ activeTab: "files", lastTab: "files" });
    useTreeStore.getState().openFolder(process.cwd());
    fs.rmSync(project, { recursive: true, force: true });
  });

  it("commits what is staged, with a message of several lines", async () => {
    write("b.ts");
    write("new.ts");
    git("add", "b.ts");
    await open();
    expect(frame()).toContain("Commit 1 file to ");
    await type("subject");
    await press("RETURN");
    await type("# no comment");
    if (process.env.SHOW_FRAMES) console.log(frame());
    expect(store().text).toBe("subject\n# no comment");
    await confirm();
    await waitFor(() => !store().isOpen);
    expect([count(), lastMessage(), git("status", "--porcelain")]).toEqual([2, "subject\n# no comment", "?? new.ts"]);
    // Nothing is left for the next one.
    await open();
    expect(store().text).toBe("");
    expect(frame()).toContain("Nothing is in Staged.");
    await type("x");
    await confirm();
    expect([store().isOpen, count()]).toEqual([true, 2]);
  }, 15_000);

  it("closes and opens the message, and works with the keyboard", async () => {
    write("b.ts");
    git("add", ".");
    await open();
    await type("by keys");
    await press("TAB", { shift: true });
    await press("RETURN");
    if (process.env.SHOW_FRAMES) console.log(frame());
    expect(frame()).toContain("▸ Message: by keys");
    await press("RETURN");
    expect(frame()).toContain("▾ Message");
    expect(frame()).toContain("  by keys");
    // From the message over the checkbox to the button.
    await press("TAB");
    await press("TAB");
    await press("TAB");
    await press("RETURN");
    await waitFor(() => !store().isOpen);
    expect([count(), lastMessage()]).toEqual([2, "by keys"]);
  }, 15_000);

  it("commits with Shift+Enter in the message, and undoes typing", async () => {
    write("b.ts");
    git("add", ".");
    await open();
    await type("x");
    await press("z", { ctrl: true });
    expect(store().text).toBe("");
    await type("quick");
    await press("RETURN", { shift: true });
    await waitFor(() => !store().isOpen);
    expect([count(), lastMessage()]).toEqual([2, "quick"]);
  }, 15_000);

  it("amends the last commit, and starts with its message", async () => {
    write("b.ts");
    git("add", ".");
    await open();
    await click("Amend the last commit");
    if (process.env.SHOW_FRAMES) console.log(frame());
    expect(store().text).toBe("first\n\nwith a body");
    expect(frame()).toContain("with a body");
    expect(frame()).not.toContain("already pushed");
    await click("Amend the last commit");
    expect(store().text).toBe("");
    await click("Amend the last commit");
    await type("the ");
    expect(store().text).toBe("the first\n\nwith a body");
    await click("Amend  ");
    await waitFor(() => !store().isOpen);
    expect([count(), lastMessage(), git("status", "--porcelain")]).toEqual([1, "the first\n\nwith a body", ""]);
  }, 15_000);

  it("warns before it amends a pushed commit, and keeps a typed message", async () => {
    git("update-ref", "refs/remotes/origin/main", "HEAD");
    await open();
    await type("mine");
    await click("Amend the last commit");
    expect(store().text).toBe("mine");
    expect(frame()).toContain("already pushed");
    await press("ESCAPE");
    await waitFor(() => !store().isOpen);
    await open();
    expect([store().text, store().isAmend, count()]).toEqual(["mine", false, 1]);
    expect(frame()).toContain("  mine");
  }, 15_000);

  it("shows why a hook refused the commit, and stays open", async () => {
    write(".git/hooks/pre-commit", "#!/bin/sh\necho 'not like this'\nexit 1\n");
    fs.chmodSync(path.join(project, ".git/hooks/pre-commit"), 0o755);
    write("b.ts");
    git("add", ".");
    await open();
    await type("x");
    await confirm();
    await waitFor(() => store().error !== null);
    expect(frame()).toContain("not like this");
    expect([store().isOpen, store().text, count()]).toEqual([true, "x", 1]);
  }, 15_000);

  it("finishes a merge once its conflicts are solved", async () => {
    git("switch", "-qc", "other");
    write("b.ts", "theirs");
    git("commit", "-qam", "theirs");
    git("switch", "-q", "-");
    write("b.ts", "ours");
    git("commit", "-qam", "ours");
    git("merge", "other");
    await open();
    expect(frame()).toContain("There are merge conflicts.");
    await press("ESCAPE");
    write("b.ts", "ours");
    git("add", ".");
    await open();
    expect(store().text).toBe("Merge branch 'other'");
    expect(frame()).not.toContain("Amend the last");
    await confirm();
    await waitFor(() => !store().isOpen);
    expect(git("log", "-1", "--format=%P").split(" ")).toHaveLength(2);
  }, 15_000);

  it("has a tooltip on the button", async () => {
    const { x, y } = find("Commit  ");
    await setup.mockMouse.moveTo(x, y);
    await settle(TOOLTIP_DELAY_MS + 200);
    if (process.env.SHOW_FRAMES) console.log(frame());
    expect(frame()).toContain("│ Commit what is in Staged │");
  }, 15_000);
});
