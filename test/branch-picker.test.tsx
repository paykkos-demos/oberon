import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { rgbToHex } from "@opentui/core";
import type { TestRendererSetup } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { NO_CONVERSATION, useConversationStore } from "../src/agent/conversation-store";
import { App } from "../src/app/App";
import { useFocusStore } from "../src/app/focus-store";
import { switchToSelected } from "../src/app/pick-branch";
import { useViewStore } from "../src/app/view-store";
import { useEditorStore } from "../src/editor/editor-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { useNavigationStore } from "../src/navigation/navigation-store";
import { useErrorStore } from "../src/shared/error-store";
import { BACKDROP_BRIGHTNESS, palette } from "../src/shared/theme";
import { TOOLTIP_DELAY_MS } from "../src/shared/use-tooltip";
import { CLOSED_PICKER, useBranchPickerStore } from "../src/version-control/branch-picker-store";
import { createAppRenderer } from "./utils/app-renderer";
import { createBranchRepository, type BranchRepository } from "./utils/branch-repository";

const [WIDTH, HEIGHT] = [120, 34];

describe("The branch picker", () => {
  let repo: BranchRepository;
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  const at = (name: string) => path.join(repo.root, name);
  const editor = () => useEditorStore.getState();
  const picker = () => useBranchPickerStore.getState();
  const settle = async (ms = 60) => {
    await Bun.sleep(ms);
    await setup.flush();
  };
  const run = async (action: () => void) => {
    act(action);
    await settle();
  };
  const waitFor = async (isReady: () => boolean) => {
    for (let i = 0; i < 80 && !isReady(); i++) await settle(50);
    expect(isReady()).toBe(true);
    await settle();
  };
  const frame = () => setup.captureCharFrame();
  const lines = () => frame().split("\n");
  const find = (text: string) => {
    const y = lines().findLastIndex((line) => line.includes(text));
    expect([text, y >= 0]).toEqual([text, true]);
    return { x: lines()[y].lastIndexOf(text), y };
  };
  const click = async (text: string) => {
    const { x, y } = find(text);
    await setup.mockMouse.click(x, y);
    await settle();
  };
  const colorsAt = ({ x, y }: { x: number; y: number }) => {
    let column = 0;
    for (const span of setup.captureSpans().lines[y].spans) {
      column += span.width;
      if (x < column) return [rgbToHex(span.fg), rgbToHex(span.bg)];
    }
    return [];
  };
  const bar = () => lines()[HEIGHT - 1];
  const open = async () => {
    await setup.mockMouse.click(bar().indexOf("main"), HEIGHT - 1);
    await waitFor(() => picker().branches !== null);
  };
  const select = async (name: string) => {
    await click(name);
    await waitFor(() => picker().checked === picker().selected);
  };
  const trySwitch = async (name: string) => {
    await select(name);
    await click("Switch");
    await waitFor(() => picker().work === null);
  };
  const error = () => useErrorStore.getState().error;

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    repo = createBranchRepository();
    editor().closeAll();
    useTreeStore.getState().openFolder(repo.root);
    useNavigationStore.setState({ activeTab: "files", lastTab: "files" });
    useFocusStore.setState({ focused: "editor" });
    useViewStore.setState({ view: "code-tree" });
    setup = await createAppRenderer({ width: WIDTH, height: HEIGHT });
    root = createRoot(setup.renderer);
    await run(() => root.render(<App onExit={() => {}} />));
    await waitFor(() => bar().includes("main"));
  });
  afterEach(() => {
    act(() => {
      useBranchPickerStore.setState(CLOSED_PICKER);
      useErrorStore.getState().closeError();
      useConversationStore.setState(NO_CONVERSATION);
      editor().closeAll();
      root.unmount();
    });
    setup.renderer.destroy();
    useTreeStore.getState().openFolder(process.cwd());
    repo.remove();
  });

  it("opens from the status bar, which has a hover effect, and closes without a switch", async () => {
    const branch = { x: bar().indexOf("main"), y: HEIGHT - 1 };
    expect(colorsAt(branch)).toEqual([palette.textDim, palette.panel]);
    await setup.mockMouse.moveTo(branch.x, branch.y);
    await settle();
    expect(colorsAt(branch)).toEqual([palette.text, palette.surfaceHover]);
    await open();
    if (process.env.SHOW_FRAMES) console.log(frame());
    expect(frame()).toMatch(/local \(2\).*remote \(2\)/);
    expect(frame()).toContain("● main");
    expect(frame()).toMatch(/feat\/local +↑ +\S+/);
    await click("feat/local");
    expect(frame()).toContain("never pushed, last commit");
    await click("Abort");
    expect([picker().isOpen, repo.branch(), useFocusStore.getState().focused]).toEqual([false, "main", "editor"]);
  });

  it("brings tabs, tree and status bar to the new branch", async () => {
    await run(() => useTreeStore.getState().toggle(at("only-main")));
    await run(() => {
      for (const name of ["only-main/deep.ts", "same.ts", "shared.ts"]) editor().open(at(name));
    });
    expect(frame()).toContain("'main'");
    const same = editor().tabs[1];
    await open();
    await trySwitch("feat/local");
    expect([error(), picker().isOpen, repo.branch()]).toEqual([null, false, "feat/local"]);
    expect(editor().tabs.map((tab) => tab.name)).toEqual(["same.ts", "shared.ts"]);
    expect(editor().tabs[0]).toBe(same);
    expect(frame()).toContain("'local'");
    expect(frame()).not.toContain("'main'");
    expect(useTreeStore.getState().entries.map((entry) => entry.name).slice(1)).toEqual(["local.ts", "same.ts", "shared.ts"]);
    await waitFor(() => bar().includes("feat/local"));
    await run(() => editor().stepHistory("undo"));
    expect(frame()).toContain("'local'");
  });

  it("keeps the caret and the scroll position where the new text allows it", async () => {
    repo.write("shared.ts", Array.from({ length: 100 }, (_, i) => `main ${i}`).join("\n"));
    repo.git("commit", "-qam", "long");
    await run(() => editor().open(at("shared.ts")));
    await run(() => editor().openAt(at("shared.ts"), { line: 90, character: 3 }));
    await open();
    await trySwitch("feat/local");
    expect(frame()).toContain("'local'");
    await waitFor(() => bar().includes("feat/local"));
    expect(editor().tabs[0].content).toBe("const from = 'local';\n");
  });

  it("creates the local branch of a remote one", async () => {
    await open();
    await trySwitch("origin/feat/remote");
    expect([error(), repo.branch()]).toEqual([null, "feat/remote"]);
  });

  it("says above the disabled button why no switch is possible, until the reason is gone", async () => {
    repo.write("shared.ts", "changed");
    await open();
    await waitFor(() => frame().includes("This file has changes that are not committed."));
    if (process.env.SHOW_FRAMES) console.log(frame());
    expect(find("shared.ts").y).toBeLessThan(find("Switch").y);
    await select("feat/local");
    expect(colorsAt(find("Switch"))[0]).toBe(palette.muted);
    await click("Switch");
    expect([error(), picker().work, repo.branch()]).toEqual([null, null, "main"]);
    const button = find("Switch");
    fs.writeFileSync(at("shared.ts"), "const from = 'main';\n");
    await waitFor(() => picker().problem === null);
    expect(frame()).not.toContain("not committed");
    expect(find("Switch")).toEqual(button);
    await click("Switch");
    await waitFor(() => !picker().isOpen);
    expect(repo.branch()).toBe("feat/local");
  });

  it("says why for unsaved files, a working agent, and files that only one branch would replace", async () => {
    await run(() => {
      editor().open(at("same.ts"));
      editor().setContent(at("same.ts"), "typed", { before: { row: 0, col: 0 }, after: { row: 0, col: 5 }, index: 5 });
    });
    await open();
    await waitFor(() => frame().includes("This file has changes that are not saved."));
    await run(() => useConversationStore.setState({ isRunning: true }));
    await waitFor(() => frame().includes("The agent is still working"));
    await run(() => {
      useConversationStore.setState({ isRunning: false });
      editor().closeAll();
    });
    repo.write("local.ts", "mine");
    await select("feat/local");
    await waitFor(() => frame().includes("the other branch would replace them"));
    await select("origin/feat/remote");
    expect(picker().problem).toBeNull();
  });

  it("shows what changed since the last check in a modal above the picker, which stays and is dimmed", async () => {
    await open();
    const title = find("local (2)");
    const before = colorsAt(title)[0];
    await select("feat/local");
    repo.write("shared.ts", "changed");
    await act(switchToSelected);
    await settle();
    expect(error()?.paths).toEqual([at("shared.ts")]);
    expect(frame()).toContain("cannot switch");
    expect(frame()).toContain("remote (2)");
    const dimmed = parseInt(colorsAt(title)[0].slice(1, 3), 16) / parseInt(before.slice(1, 3), 16);
    expect(dimmed).toBeCloseTo(BACKDROP_BRIGHTNESS, 1);
    await click("OK");
    expect([error(), picker().isOpen, picker().selected, repo.branch()]).toEqual([null, true, "refs/heads/feat/local", "main"]);
    expect(colorsAt(title)[0]).toBe(before);
  });

  it("opens the list of files that are in the way, with five rows at most", async () => {
    for (let i = 0; i < 9; i++) repo.write(`file${i}.ts`, "");
    repo.git("add", ".");
    await open();
    await waitFor(() => frame().includes("9 files have changes that are not committed."));
    expect(frame()).toContain("▸ file0.ts, file1.ts, file2.ts and 6 more");
    await click("▸ file0.ts");
    await settle(150);
    if (process.env.SHOW_FRAMES) console.log(frame());
    expect(frame()).toContain("▾ 9 files");
    expect(lines().filter((line) => /│ {4}file\d\.ts/.test(line.slice(5))).length).toBe(5);
    const { x, y } = find("file4.ts");
    for (let i = 0; i < 20; i++) await setup.mockMouse.scroll(x, y, "down");
    await settle(150);
    expect(frame()).toContain("file8.ts");
    await click("▾ 9 files");
    expect(frame()).toContain("and 6 more");
  });

  /** The place of the delete button in the row of a branch. */
  const deleteButton = (name: string) => ({ x: find(name).x - 2, y: find(name).y });

  it("deletes a local branch after a question, but never the current one", async () => {
    await open();
    expect(frame()).toContain("● main");
    const button = deleteButton("feat/local");
    await setup.mockMouse.moveTo(button.x, button.y);
    await settle();
    expect(colorsAt(button)).toEqual([palette.gitDeleted, palette.surfaceHover]);
    await settle(TOOLTIP_DELAY_MS + 100);
    if (process.env.SHOW_FRAMES) console.log(frame());
    expect(frame()).toContain("│ Delete this branch (Delete) │");
    await setup.mockMouse.click(button.x, button.y);
    await waitFor(() => frame().includes("1 commit is only in this branch"));
    if (process.env.SHOW_FRAMES) console.log(frame());
    expect(frame()).not.toContain("Delete this branch (");
    // The button of the question, which is above the one of the picker.
    const y = lines().findIndex((line) => line.includes("Abort"));
    await setup.mockMouse.click(lines()[y].indexOf("Abort"), y);
    await settle();
    expect([picker().isOpen, picker().deletion, repo.git("branch", "--list", "feat/local") !== ""]).toEqual([true, null, true]);
    await setup.mockMouse.click(button.x, button.y);
    await waitFor(() => frame().includes("1 commit is only in this branch"));
    await click("Delete ");
    await waitFor(() => picker().deletion === null);
    expect([repo.git("branch", "--list", "feat/local"), error()]).toEqual(["", null]);
    expect(frame()).toContain("local (1)");
  }, 10_000);

  it("deletes a remote branch, and says so if that fails", async () => {
    await open();
    const button = deleteButton("origin/feat/remote");
    await setup.mockMouse.click(button.x, button.y);
    await waitFor(() => typeof picker().deletion?.ownCommits === "number");
    expect(frame().replace(/[│\s]+/g, " ")).toContain("gone for everybody");
    repo.git("remote", "set-url", "origin", "/nowhere");
    await click("Delete ");
    await waitFor(() => error() !== null);
    expect(frame()).toContain("not deleted");
    await click("OK");
    repo.git("remote", "set-url", "origin", path.join(path.dirname(repo.root), "remote.git"));
    await setup.mockMouse.click(button.x, button.y);
    await waitFor(() => typeof picker().deletion?.ownCommits === "number");
    await click("Delete ");
    await waitFor(() => picker().deletion === null);
    expect([error(), repo.git("ls-remote", "origin", "refs/heads/feat/remote")]).toEqual([null, ""]);
    expect(frame()).toContain("remote (1)");
  });

  const press = async (...keys: string[]) => {
    for (const key of keys) {
      setup.renderer.stdin.emit("data", Buffer.from(key));
      await settle(90);
    }
  };
  const [ENTER, ESCAPE, TAB, BACK_TAB] = ["\r", "\x1b", "\t", "\x1b[Z"];
  const [UP, DOWN, RIGHT, DELETE] = ["\x1b[A", "\x1b[B", "\x1b[C", "\x1b[3~"];
  const frameColor = (label: string) => colorsAt({ x: find(label).x - 3, y: find(label).y })[0];

  it("switches with the keyboard", async () => {
    await open();
    expect([frameColor("local (2)"), frameColor("remote (2)")]).toEqual([palette.highlight, palette.borderDim]);
    await press(DOWN);
    expect(picker().selected).toBe("refs/heads/main");
    await press(DOWN, DOWN);
    expect(picker().selected).toBe("refs/heads/feat/local");
    // Past the push button of the selected row.
    await press(RIGHT, RIGHT, UP);
    expect(picker().selected).toBe("refs/remotes/origin/main");
    expect(frameColor("remote (2)")).toBe(palette.highlight);
    await press(BACK_TAB, DOWN, DOWN);
    await waitFor(() => picker().checked === "refs/heads/feat/local");
    await press(ENTER);
    await waitFor(() => !picker().isOpen);
    expect(repo.git("branch", "--show-current")).toBe("feat/local");
  });

  it("asks before the Delete key deletes, with Abort preselected, and goes back to the list", async () => {
    await open();
    // The current branch stays.
    await press(DOWN, DELETE);
    expect(picker().deletion).toBeNull();
    await press(DOWN, DELETE);
    await waitFor(() => frame().includes("1 commit is only in this branch"));
    await press(ENTER);
    expect([picker().isOpen, picker().deletion]).toEqual([true, null]);
    await press(DELETE);
    await waitFor(() => frame().includes("1 commit is only in this branch"));
    await press(BACK_TAB, ENTER);
    await waitFor(() => picker().deletion === null);
    expect(repo.git("branch", "--list", "feat/local")).toBe("");
    // The focus is at the local list, left of the other one.
    await press(RIGHT, DOWN);
    expect(picker().selected).toStartWith("refs/remotes/origin/");
    await press(ESCAPE);
    expect(picker().isOpen).toBe(false);
  });

  it("opens and scrolls the files with the keyboard", async () => {
    for (let i = 0; i < 9; i++) repo.write(`file${i}.ts`, "");
    repo.git("add", ".");
    await open();
    await waitFor(() => frame().includes("and 6 more"));
    await press(TAB, TAB);
    expect(colorsAt(find("▸ file0.ts"))[0]).toBe(palette.highlight);
    await press(ENTER);
    expect(colorsAt(find("▾ 9 files"))[0]).toBe(palette.highlight);
    await press(DOWN, DOWN, DOWN, DOWN);
    expect(frame()).toContain("file8.ts");
    await press(" ");
    expect(frame()).toContain("and 6 more");
  });

  it("grays out the current branch, which cannot be switched to", async () => {
    await open();
    expect(colorsAt({ x: find("● main").x + 3, y: find("● main").y })).toEqual([palette.muted, palette.panel]);
    await select("● main");
    await waitFor(() => frame().includes("main is already the current branch."));
    await click("Switch");
    expect([picker().isOpen, picker().work, error()]).toEqual([true, null, null]);
  });

  it("pushes with the sign of a branch, after a question", async () => {
    const isPushed = () => repo.git("ls-remote", "origin", "refs/heads/feat/local") !== "";
    await open();
    const found = find(" ↑  ");
    const sign = { x: found.x + 1, y: found.y };
    expect(sign.y).toBe(find("× feat/local").y);
    expect(colorsAt(sign)).toEqual([palette.gitModified, palette.panel]);
    await click("feat/local");
    await setup.mockMouse.moveTo(1, 1);
    await settle();
    expect(colorsAt(sign)).toEqual([palette.markedText, palette.marked]);
    await setup.mockMouse.moveTo(sign.x, sign.y);
    await settle();
    expect(colorsAt(sign)).toEqual([palette.highlight, palette.surfaceHover]);
    await settle(TOOLTIP_DELAY_MS + 100);
    if (process.env.SHOW_FRAMES) console.log(frame());
    expect(frame()).toContain("│ Push this branch │");
    await setup.mockMouse.click(sign.x, sign.y);
    await settle();
    if (process.env.SHOW_FRAMES) console.log(frame());
    expect(frame().replace(/[│\s]+/g, " ")).toContain("Push feat/local to origin/feat/local? This creates the remote branch.");
    expect(frame()).not.toContain("Push this branch");
    // Abort is preselected.
    await press(ENTER);
    expect([picker().push, picker().isOpen, isPushed()]).toEqual([null, true, false]);
    // With the keyboard: the row, its button, and Push.
    await press(DOWN, DOWN, RIGHT);
    expect(colorsAt({ x: find(" ↑  ").x + 1, y: find(" ↑  ").y })[0]).toBe(palette.highlight);
    await press(ENTER, BACK_TAB, ENTER);
    await waitFor(() => picker().done === "Pushed");
    expect([picker().push, error(), isPushed()]).toEqual([null, null, true]);
    expect(frame()).toContain("remote (3)");
    // The button is gone, so the list has the focus again.
    await press(UP);
    expect(picker().selected).toBe("refs/heads/main");
  }, 10_000);

  it("shows what to push and to pull in the same way, side by side", async () => {
    repo.git("push", "-qu", "origin", "feat/local");
    repo.git("commit", "-q", "--allow-empty", "-m", "mine");
    repo.gitIn(repo.other, "commit", "-q", "--allow-empty", "-m", "theirs");
    repo.gitIn(repo.other, "push", "-q");
    repo.git("fetch", "-q");
    await open();
    if (process.env.SHOW_FRAMES) console.log(frame());
    const { x, y } = find("↑ 1    ↓ 1");
    expect(y).toBe(find("● main").y);
    expect(colorsAt({ x, y })).toEqual([palette.gitModified, palette.panel]);
    expect(colorsAt({ x: x + 7, y })).toEqual(colorsAt({ x, y }));
    // It has to be pulled first, so only that is a button.
    await setup.mockMouse.moveTo(x, y);
    await settle();
    expect(colorsAt({ x, y })).toEqual([palette.gitModified, palette.surfaceHover]);
    await setup.mockMouse.moveTo(x + 7, y);
    await settle();
    expect(colorsAt({ x: x + 7, y })).toEqual([palette.highlight, palette.surfaceHover]);
  });

  it("says why a push failed", async () => {
    await open();
    repo.git("remote", "set-url", "origin", "/nowhere");
    await click(" ↑  ");
    await press(BACK_TAB, ENTER);
    await waitFor(() => error() !== null);
    expect(frame()).toContain("push failed");
    expect([picker().push, picker().work]).toEqual([null, null]);
  });

  it("pulls the current branch, if there is something to pull", async () => {
    const list = () => lines().slice(find("● main").y, find("× feat/local").y + 1).join("\n");
    await open();
    await run(() => editor().open(at("shared.ts")));
    fs.writeFileSync(path.join(repo.other, "shared.ts"), "pulled");
    repo.gitIn(repo.other, "commit", "-qam", "theirs");
    repo.gitIn(repo.other, "push", "-q");
    expect(list()).not.toContain("↓");
    await click("↻");
    await waitFor(() => picker().done === "Fetched");
    expect(list()).toContain("↓ 1");
    if (process.env.SHOW_FRAMES) console.log(frame());
    // With the keyboard.
    const url = repo.git("remote", "get-url", "origin");
    repo.git("remote", "set-url", "origin", "/nowhere");
    await select("● main");
    await press(TAB);
    expect(colorsAt(find("↓ 1"))[0]).toBe(palette.highlight);
    await press(ENTER);
    await waitFor(() => error() !== null);
    expect(frame()).toContain("pull failed");
    expect(picker().work).toBeNull();
    // Down in a button goes on in the list.
    await click("OK");
    await press(DOWN);
    expect(picker().selected).toBe("refs/heads/feat/local");
    repo.git("remote", "set-url", "origin", url);
    await click("↓ 1");
    await waitFor(() => picker().work === null && picker().done !== null);
    expect([picker().isOpen, picker().done, error()]).toEqual([true, "Pulled", null]);
    expect(editor().tabs[0].content).toBe("pulled");
    expect(list()).not.toContain("↓");
  }, 10_000);

  it("fetches new branches, and says so if that fails", async () => {
    repo.gitIn(repo.other, "switch", "-qc", "feat/new");
    repo.gitIn(repo.other, "push", "-q", "origin", "feat/new");
    await open();
    expect(frame()).not.toContain("origin/feat/new");
    await click("↻");
    await waitFor(() => picker().work === null);
    expect(frame()).toContain("origin/feat/new");
    expect(frame()).toContain("Fetched");
    repo.git("remote", "set-url", "origin", "/nowhere");
    await click("↻");
    await waitFor(() => error() !== null);
    expect(frame()).toContain("fetch failed");
  });

  it("shows the tooltip of the fetch button inside the window", async () => {
    await open();
    const { x, y } = find("↻");
    await setup.mockMouse.moveTo(x, y);
    await settle(TOOLTIP_DELAY_MS + 100);
    expect(frame()).toContain("│ Fetch from the remotes │");
    if (process.env.SHOW_FRAMES) console.log(frame());
  }, 10_000);

  it("scrolls many branches in a list that keeps its size, also in a low window", async () => {
    await open();
    const height = () => lines().filter((line) => /[╭╰]─.*[╮╯]\s*.*[╭╰]/.test(line)).length;
    const frames = height();
    const last = find("Abort").y;
    await click("Abort");
    for (let i = 0; i < 40; i++) repo.git("branch", `many/${String(i).padStart(2, "0")}`, "feat/local");
    await open();
    expect([height(), find("Abort").y]).toEqual([frames, last]);
    expect(frame()).not.toContain("many/39");
    const { x, y } = find("many/01");
    for (let i = 0; i < 50; i++) await setup.mockMouse.scroll(x, y, "down");
    await settle(200);
    expect(frame()).toContain("many/39");
    act(() => setup.resize(80, 20));
    await settle(200);
    if (process.env.SHOW_FRAMES) console.log(frame());
    // The lists got shorter, and cover nothing below them.
    const listEnd = lines().findIndex((line) => /╰─+╯ ╰─+╯/.test(line));
    expect(listEnd).toBeLessThan(find("No branch selected").y);
    expect(frame()).toContain("Abort");
    expect(frame()).toContain("Switch");
  });
});
