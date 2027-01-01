import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { rgbToHex } from "@opentui/core";
import type { TestRendererSetup } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { NO_CONNECTION, useAgentStore } from "../src/agent/agent-store";
import { useConversationStore } from "../src/agent/conversation-store";
import { usePromptStore } from "../src/agent/prompt-store";
import { App } from "../src/app/App";
import { useFocusStore } from "../src/app/focus-store";
import { useViewStore } from "../src/app/view-store";
import { useEditorStore } from "../src/editor/editor-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { useMenuBarStore } from "../src/menus/menu-bar-store";
import { useNavigationStore } from "../src/navigation/navigation-store";
import { NEW_SEARCH, useSearchStore } from "../src/search/search-store";
import { createAppRenderer } from "./utils/app-renderer";
import { createTempProject } from "./utils/temp-project";

const UNDO = "\x1a";
const REDO = "\x19";
const TREE_WIDTH = 40;

describe("Undo and redo", () => {
  const { connect } = useAgentStore.getState();
  const project = createTempProject();
  const [b, emoji, windows] = ["b.ts", "emoji.txt", "crlf.txt"].map((name) => path.join(project, name));
  const lines = path.join(project, "lines.ts");
  fs.writeFileSync(lines, "function f() {\n  let a;\n  return a;\n}\n");
  fs.writeFileSync(emoji, "a👩‍👩‍👧b\tö\nlast");
  fs.writeFileSync(windows, "\uFEFFone\r\ntwo\r\n");
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  const settle = async () => {
    await Bun.sleep(110);
    await setup.flush();
  };
  const send = async (...keys: string[]) => {
    for (const key of keys) setup.renderer.stdin.emit("data", Buffer.from(key));
    await settle();
  };
  const type = async (text: string) => {
    await setup.mockInput.typeText(text);
    await settle();
  };
  const run = async (action: () => void) => {
    act(action);
    await settle();
  };
  const editor = () => useEditorStore.getState();
  const contentOf = (file: string) => editor().tabs.find((tab) => tab.path === file)?.content;
  const open = (file: string) =>
    run(() => {
      editor().open(file);
      useFocusStore.setState({ focused: "editor" });
    });
  const find = (text: string) => {
    const lines = setup.captureCharFrame().split("\n");
    const y = lines.findIndex((line) => line.includes(text));
    expect(y).toBeGreaterThanOrEqual(0);
    return { x: lines[y].indexOf(text), y };
  };
  const click = async (text: string) => {
    const { x, y } = find(text);
    await setup.mockMouse.click(x, y);
    await settle();
  };
  const shown = () => setup.captureCharFrame().split("\n").map((line) => line.slice(TREE_WIDTH)).join("\n");

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    editor().closeAll();
    useTreeStore.getState().openFolder(project);
    useNavigationStore.setState({ activeTab: "files", lastTab: "files" });
    useSearchStore.setState(NEW_SEARCH);
    useMenuBarStore.getState().closeMenu();
    useViewStore.setState({ view: "code-tree" });
    setup = await createAppRenderer({ width: 110, height: 24 });
    root = createRoot(setup.renderer);
    act(() => root.render(<App onExit={() => {}} />));
    await open(b);
  });
  afterEach(() => {
    act(() => root.unmount());
    setup.renderer.destroy();
  });
  afterAll(() => {
    editor().closeAll();
    useNavigationStore.setState({ activeTab: "files", lastTab: "files" });
    useSearchStore.setState(NEW_SEARCH);
    useTreeStore.getState().openFolder(process.cwd());
  });

  it("keeps a history for each tab, also while another one is active", async () => {
    const [original, other] = [contentOf(b)!, contentOf(b)!];
    await type("one two");
    await open(windows);
    await type("X");
    await open(b);
    await send(UNDO);
    expect(contentOf(b)).toBe(`one${other}`);
    expect(shown()).toContain(`one${original.split("\n")[0]}`);
    await send(UNDO, UNDO);
    expect(contentOf(b)).toBe(original);
    expect(contentOf(windows)).toBe("Xone\ntwo\n");
    await send(REDO, REDO, REDO);
    expect(contentOf(b)).toBe(`one two${original}`);
    await type("!");
    expect(contentOf(b)).toBe(`one two!${original}`);
    await open(windows);
    await send(UNDO);
    expect(contentOf(windows)).toBe("one\ntwo\n");
  });

  it("forgets the history when the tab is closed", async () => {
    const original = contentOf(b)!;
    await type("x");
    await run(() => editor().close(b));
    await open(b);
    await send(UNDO);
    expect(contentOf(b)).toBe(original);
    await send(REDO);
    expect(contentOf(b)).toBe(original);
  });

  it("undoes keys that arrive at once, and goes on typing from there", async () => {
    const original = contentOf(b)!;
    await send("a", "b", UNDO, "c");
    const typed = contentOf(b)!;
    await type("d");
    expect(contentOf(b)).toBe(typed.replace("c", "cd"));
    await send(UNDO);
    expect(typed.endsWith(original)).toBe(true);
    expect(shown()).toContain(typed.split("\n")[0]);
    await send(UNDO, UNDO, UNDO);
    expect(contentOf(b)).toBe(original);
  });

  it("brings back a replaced selection in one step, with emoji and tabs in the text", async () => {
    await open(emoji);
    const original = contentOf(emoji)!;
    // OpenTUI also selects the character at the caret, so this takes three.
    await send("\x1b[1;2C", "\x1b[1;2C");
    await type("Z");
    expect(contentOf(emoji)).toBe("Z\tö\nlast");
    await send(UNDO);
    expect(contentOf(emoji)).toBe(original);
    await type("-");
    expect(contentOf(emoji)).toContain("-");
    await send(UNDO);
    expect(contentOf(emoji)).toBe(original);
  });

  it("takes back an indentation of several lines in one step", async () => {
    await open(lines);
    const before = contentOf(lines);
    await send("\x1b[1;2B", "\x1b[1;2B", "\t");
    expect(contentOf(lines)).toBe("  function f() {\n    let a;\n    return a;\n}\n");
    await send(UNDO);
    expect(contentOf(lines)).toBe(before);
    await send(REDO, "\x1b[Z");
    expect(contentOf(lines)).not.toBe(before);
  });

  it("undoes a paste of several lines", async () => {
    const original = contentOf(b)!;
    await setup.mockInput.pasteBracketedText("one\ntwo\n");
    await settle();
    expect(contentOf(b)).toBe(`one\ntwo\n${original}`);
    await send(UNDO);
    expect(contentOf(b)).toBe(original);
    expect(shown()).not.toContain("two");
  });

  it("has an Edit menu whose entries work without the focus", async () => {
    const original = contentOf(b)!;
    await type("x");
    await run(() => useFocusStore.setState({ focused: "navigation" }));
    await click("Edit");
    expect(find("Undo").x).toBeGreaterThan(find("Edit").x);
    await click("Undo");
    expect(contentOf(b)).toBe(original);
    expect(useMenuBarStore.getState().open).toBe(false);
    expect(useFocusStore.getState().focused).toBe("navigation");
    await click("File");
    await send("\x1b[C");
    await send("\x1b[B");
    await send("\r");
    expect(contentOf(b)).toBe(`x${original}`);
    await send(UNDO);
    expect(contentOf(b)).toBe(original);
  });

  it("keeps the colors of the lines that did not change", async () => {
    await open(lines);
    await Bun.sleep(300);
    const colors = () =>
      setup.captureSpans().lines.flatMap((line) => line.spans).filter(({ text }) => text.includes("return"))
        .map(({ fg }) => rgbToHex(fg));
    const before = colors();
    expect(before.length).toBeGreaterThan(0);
    await type("x");
    await Bun.sleep(200);
    act(() => editor().stepHistory("undo"));
    await setup.flush();
    expect(colors()).toEqual(before);
  });

  it("changes the search field that gets the keys, and not the tab", async () => {
    await type("x");
    const typed = contentOf(b);
    await run(() => {
      useNavigationStore.setState({ activeTab: "search", lastTab: "search" });
      useFocusStore.setState({ focused: "navigation" });
      useSearchStore.getState().toggleDetails();
    });
    const options = () => useSearchStore.getState().options;
    await type("*.ts, *.js");
    await send("\t");
    await type("old");
    await send("\x1b[Z", "\x1b[Z");
    await type("one two");
    expect(options()).toMatchObject({ query: "one two", include: "*.ts, *.js", exclude: "old" });
    await send(UNDO);
    expect(options().query).toBe("one");
    expect(setup.captureCharFrame()).not.toContain("one two");
    await click("Edit");
    await click("Redo");
    expect(options().query).toBe("one two");
    expect(find("one two").y).toBeGreaterThan(0);
    // The caret comes back too.
    await send("\x1b[D", "\x7f", UNDO);
    await type("-");
    expect(options().query).toBe("one tw-o");
    await send("\t", UNDO);
    expect(options()).toMatchObject({ query: "one tw-o", include: "*.ts,", exclude: "old" });
    expect(contentOf(b)).toBe(typed);
    await run(() => useFocusStore.setState({ focused: "editor" }));
    await send(UNDO);
    expect(contentOf(b)).not.toBe(typed);
    expect(options().include).toBe("*.ts,");
  });

  describe("in agent mode", () => {
    const { submit } = useConversationStore.getState();
    const prompt = () => usePromptStore.getState().text;
    const start = async () => {
      await type("x");
      await run(() => {
        useNavigationStore.setState({ activeTab: "agent", lastTab: "agent" });
        useFocusStore.setState({ focused: "agent-input" });
      });
      await type("one two");
      expect(shown()).toContain("one two");
    };
    beforeEach(() => {
      useAgentStore.setState({ connect: () => Promise.resolve(), status: "connected", modelKey: "p/m" });
      useConversationStore.setState({ submit: () => true });
    });
    afterEach(() => {
      useAgentStore.setState({ ...NO_CONNECTION, connect });
      useConversationStore.setState({ submit });
    });

    it("changes the input with the keys, whichever panel has the focus, and not the hidden tab", async () => {
      await start();
      const hidden = contentOf(b);
      await send(UNDO);
      expect(prompt()).toBe("one");
      expect(shown()).toContain("one");
      expect(shown()).not.toContain("two");
      for (const focused of ["agent-output", "navigation"] as const) {
        await run(() => useFocusStore.setState({ focused }));
        await send(REDO);
        expect(shown()).toContain("one two");
        await send(UNDO);
        expect(shown()).not.toContain("two");
      }
      expect(contentOf(b)).toBe(hidden);
    });

    it("changes the input from the Edit menu", async () => {
      await start();
      await click("Edit");
      await click("Undo");
      expect(shown()).not.toContain("two");
      await click("Edit");
      await click("Redo");
      expect(shown()).toContain("one two");
      await type("!");
      expect(prompt()).toBe("one two!");
    });

    it("does not bring back a text that was sent", async () => {
      for (const submitText of [() => click("Send"), () => send("\x1b[13;2u")]) {
        await start();
        await submitText();
        expect(prompt()).toBe("");
        await send(UNDO);
        expect(shown()).not.toContain("one");
        await run(() => useNavigationStore.setState({ activeTab: "files", lastTab: "files" }));
        await open(b);
      }
    });
  });
});
