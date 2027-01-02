import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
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
import { setTrash } from "../src/file-tree/trash";
import { useTreeStore } from "../src/file-tree/tree-store";
import { useNavigationStore } from "../src/navigation/navigation-store";
import { useErrorStore } from "../src/shared/error-store";
import { palette } from "../src/shared/theme";
import { TOOLTIP_DELAY_MS } from "../src/shared/use-tooltip";
import { stageChanges, targetsOf, unstageChanges } from "../src/version-control/change-actions";
import { useChangeGroupsStore } from "../src/version-control/change-groups-store";
import { readGitStatus } from "../src/version-control/git-status";
import type { FileChange } from "../src/version-control/parse-status";
import { NO_REVERT, useRevertStore } from "../src/version-control/revert-store";
import { createAppRenderer } from "./utils/app-renderer";
import { createTempProject } from "./utils/temp-project";

let project: string;
const git = (...args: string[]) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: project, encoding: "utf8" });
const at = (name: string) => path.join(project, name);
const write = (name: string, text = "changed") => fs.writeFileSync(at(name), text);
const read = (name: string) => fs.readFileSync(at(name), "utf8");
const status = () => git("status", "--porcelain", "--untracked-files=all").stdout.split("\n").filter((line) => line !== "");

beforeEach(() => {
  project = createTempProject();
  git("add", ".");
  git("commit", "-qm", "all");
});
afterEach(() => fs.rmSync(project, { recursive: true, force: true }));

describe("The git commands of the buttons", () => {
  const changes = () => readGitStatus(project);

  it("only touches the files it gets, whatever their names, also from a folder inside", async () => {
    write("[b].ts");
    write("b.ts");
    write("ä ö.ts");
    const { unstaged } = await changes();
    const chosen = unstaged.filter(({ name }) => name !== "b.ts");
    expect(await stageChanges(at("alpha"), chosen)).toBeNull();
    expect((await changes()).staged.map(({ name }) => name)).toEqual(["[b].ts", "ä ö.ts"]);
    expect(await unstageChanges(at("alpha"), chosen)).toBeNull();
    expect((await changes()).staged).toEqual([]);
  });

  it("adds deleted files, and takes out both paths of a renamed one", async () => {
    fs.rmSync(at("README.md"));
    expect(await stageChanges(project, (await changes()).unstaged)).toBeNull();
    expect(status()).toEqual(["D  README.md"]);
    git("mv", "b.ts", "c.ts");
    const { staged } = await changes();
    expect(staged.map(({ kind }) => kind)).toEqual(["deleted", "renamed"]);
    expect(await unstageChanges(project, staged)).toBeNull();
    expect((await changes()).staged).toEqual([]);
  });

  it("takes files out before the first commit", async () => {
    git("update-ref", "-d", "HEAD");
    const { staged } = await changes();
    expect(staged.length).toBeGreaterThan(0);
    expect(await unstageChanges(project, staged)).toBeNull();
    expect((await changes()).staged).toEqual([]);
  });

  it("offers only what is possible", () => {
    const change = (file: string, kind: FileChange["kind"]): FileChange => ({ path: file, name: file, folder: "", kind });
    const [modified, conflict, repository] = [change("a", "modified"), change("b", "conflict"), change("c/", "untracked")];
    const all = [modified, conflict, repository];
    expect(targetsOf("revert", "unstaged", all)).toEqual([modified]);
    expect(targetsOf("add", "unstaged", all, true)).toEqual([modified, repository]);
    expect(targetsOf("add", "unstaged", [conflict])).toEqual([conflict]);
    expect(targetsOf("unstage", "unstaged", all)).toEqual([]);
    expect(targetsOf("revert", "staged", all)).toEqual([]);
    expect(targetsOf("unstage", "staged", all)).toEqual(all);
  });
});

describe("The buttons in the list of changed files", () => {
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;
  let trashed: string[];

  const settle = async (ms = 60) => {
    await Bun.sleep(ms);
    await setup.flush();
  };
  const lines = () => setup.captureCharFrame().split("\n");
  const waitFor = async (isReady: () => boolean) => {
    for (let i = 0; i < 80 && !isReady(); i++) await settle(50);
    expect(isReady()).toBe(true);
    await settle();
  };
  const buttonIn = (row: string, icon: string) => {
    const y = lines().findIndex((line) => line.slice(0, 48).includes(row));
    expect([row, y >= 0]).toEqual([row, true]);
    return { x: lines()[y].slice(0, 48).lastIndexOf(icon), y };
  };
  const click = async (row: string, icon: string) => {
    const { x, y } = buttonIn(row, icon);
    expect([row, icon, x > 0]).toEqual([row, icon, true]);
    await setup.mockMouse.click(x, y);
    await settle();
  };
  const clickText = async (text: string) => {
    const y = lines().findLastIndex((line) => line.includes(text));
    await setup.mockMouse.click(lines()[y].lastIndexOf(text), y);
    await settle();
  };
  const isShown = (text: string) => lines().some((line) => line.includes(text));
  const asked = () => useRevertStore.getState().changes.map(({ path: file }) => file);

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    trashed = [];
    setTrash((paths) => {
      trashed.push(...paths);
      for (const file of paths) fs.rmSync(file);
      return Promise.resolve(null);
    });
    useEditorStore.getState().closeAll();
    useTreeStore.getState().openFolder(project);
    useNavigationStore.setState({ activeTab: "version-control", lastTab: "version-control" });
    useFocusStore.setState({ focused: "editor" });
    useViewStore.setState({ view: "code-tree" });
    useChangeGroupsStore.setState({ collapsed: new Set() });
    setup = await createAppRenderer({ width: 120, height: 34 });
    root = createRoot(setup.renderer);
    act(() => root.render(<App onExit={() => {}} />));
    write("b.ts");
    write("new.ts");
    fs.rmSync(at("README.md"));
    await waitFor(() => isShown("Changes") && isShown("new.ts") && isShown("README.md"));
  });
  afterEach(() => {
    act(() => {
      useRevertStore.setState(NO_REVERT);
      useErrorStore.getState().closeError();
      useEditorStore.getState().closeAll();
      root.unmount();
    });
    setup.renderer.destroy();
    setTrash(() => Promise.resolve("The trash is not available."));
    useNavigationStore.setState({ activeTab: "files", lastTab: "files" });
    useTreeStore.getState().openFolder(process.cwd());
  });

  it("adds a file or all of them, and takes them out again", async () => {
    await click("b.ts", "+");
    await waitFor(() => isShown("Staged"));
    if (process.env.SHOW_FRAMES) console.log(setup.captureCharFrame());
    expect(status()).toEqual([" D README.md", "M  b.ts", "?? new.ts"]);
    // Neither opens the file nor selects it.
    expect(useEditorStore.getState().tabs).toEqual([]);
    expect(buttonIn("Staged", "↶").x).toBe(-1);
    expect(buttonIn("Staged", "−").x).toBe(buttonIn("Changes", "+").x);
    await click("Changes", "+");
    await waitFor(() => !isShown("Changes"));
    expect(status()).toEqual(["D  README.md", "M  b.ts", "A  new.ts"]);
    await click("b.ts", "−");
    await waitFor(() => isShown("Changes"));
    await click("Staged", "−");
    await waitFor(() => !isShown("Staged"));
    expect(status()).toEqual([" D README.md", " M b.ts", "?? new.ts"]);
    expect(useErrorStore.getState().error).toBeNull();
  }, 15_000);

  it("reverts a file after a question, and keeps what is staged", async () => {
    write("b.ts", "staged");
    git("add", "b.ts");
    write("b.ts", "later");
    await waitFor(() => isShown("Staged"));
    act(() => useEditorStore.getState().open(at("b.ts")));
    const y = lines().findLastIndex((line) => line.slice(0, 48).includes("b.ts"));
    await setup.mockMouse.click(lines()[y].indexOf("↶"), y);
    await settle();
    expect(asked()).toEqual(["b.ts"]);
    if (process.env.SHOW_FRAMES) console.log(setup.captureCharFrame());
    // Abort is preselected.
    act(() => setup.mockInput.pressEnter());
    await settle();
    expect([asked(), read("b.ts")]).toEqual([[], "later"]);
    await setup.mockMouse.click(lines()[y].indexOf("↶"), y);
    await settle();
    await clickText("Revert ");
    await waitFor(() => asked().length === 0);
    expect(read("b.ts")).toBe("staged");
    expect(useEditorStore.getState().tabs[0].content).toBe("staged");
    expect(trashed).toEqual([]);
  }, 15_000);

  it("reverts all, and moves new files to the trash", async () => {
    await click("Changes", "↶");
    expect(asked()).toEqual(["README.md", "b.ts", "new.ts"]);
    if (process.env.SHOW_FRAMES) console.log(setup.captureCharFrame());
    // Added meanwhile, so it is no new file any more.
    write("other.ts");
    await clickText("Revert ");
    await waitFor(() => asked().length === 0);
    expect(status()).toEqual(["?? other.ts"]);
    expect([read("b.ts"), trashed]).toEqual(["const b = 1;\n", [at("new.ts")]]);
    expect(useErrorStore.getState().error).toBeNull();
  }, 15_000);

  it("leaves a new file alone that was added since the question", async () => {
    await click("new.ts", "↶");
    git("add", "new.ts");
    await clickText("Revert ");
    await waitFor(() => asked().length === 0);
    expect([read("new.ts"), trashed]).toEqual(["changed", []]);
  }, 15_000);

  it("does not revert a file with unsaved changes", async () => {
    act(() => useEditorStore.getState().open(at("b.ts")));
    act(() => useEditorStore.setState(({ tabs }) => ({ tabs: tabs.map((tab) => ({ ...tab, content: "typed" })) })));
    await click("Changes", "↶");
    expect([asked(), useErrorStore.getState().error?.paths]).toEqual([[], [at("b.ts")]]);
  }, 15_000);

  it("has a hover effect and a tooltip, which stays inside the panel", async () => {
    const { x, y } = buttonIn("b.ts", "↶");
    await setup.mockMouse.moveTo(x, y);
    await settle();
    let column = 0;
    const span = setup.captureSpans().lines[y].spans.find(({ width }) => (column += width) > x);
    expect(rgbToHex(span!.fg)).toBe(palette.highlight);
    await settle(TOOLTIP_DELAY_MS + 100);
    if (process.env.SHOW_FRAMES) console.log(setup.captureCharFrame());
    expect(lines()[y + 2].slice(0, 48)).toContain("│ Revert this file │");
  }, 15_000);
});
