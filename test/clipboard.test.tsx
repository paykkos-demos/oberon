import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { MouseButtons, type MouseButton, type TestRendererSetup } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { NO_CONNECTION, useAgentStore } from "../src/agent/agent-store";
import { useConversationStore } from "../src/agent/conversation-store";
import { usePromptStore } from "../src/agent/prompt-store";
import { App } from "../src/app/App";
import { useFocusStore } from "../src/app/focus-store";
import { useViewStore } from "../src/app/view-store";
import { useEditorStore } from "../src/editor/editor-store";
import { useSelectionStore } from "../src/file-tree/selection-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { useContextMenuStore } from "../src/menus/context-menu-store";
import { useNavigationStore } from "../src/navigation/navigation-store";
import { NEW_SEARCH, useSearchStore } from "../src/search/search-store";
import { memoryClipboard, readClipboard, setClipboard, writeClipboard } from "../src/shared/clipboard";
import { useErrorStore } from "../src/shared/error-store";
import { createAppRenderer } from "./utils/app-renderer";
import { createTempProject } from "./utils/temp-project";

const [ALL, COPY, PASTE, CUT, UNDO] = ["\x01", "\x03", "\x16", "\x18", "\x1a"];
const TEXT = "first line\nsecond 👩‍👩‍👧 ö\nlast";

describe("Copy, cut and paste", () => {
  const { connect } = useAgentStore.getState();
  const project = createTempProject();
  const file = path.join(project, "text.txt");
  fs.writeFileSync(file, TEXT);
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  const settle = async () => {
    await Bun.sleep(60);
    await setup.flush();
  };
  const send = async (...keys: string[]) => {
    for (const key of keys) {
      setup.renderer.stdin.emit("data", Buffer.from(key));
      await settle();
    }
  };
  const run = async (action: () => void) => {
    act(action);
    await settle();
  };
  const content = () => useEditorStore.getState().tabs.find((tab) => tab.path === file)?.content;
  const menuIds = () => {
    const { open, items } = useContextMenuStore.getState();
    return open ? items.map((item) => item.id) : null;
  };
  const find = (text: string) => {
    const lines = setup.captureCharFrame().split("\n");
    const y = lines.findIndex((line) => line.includes(text));
    expect(y).toBeGreaterThanOrEqual(0);
    return { x: lines[y].indexOf(text), y };
  };
  const click = async (text: string, dx = 0, button: MouseButton = MouseButtons.LEFT) => {
    const { x, y } = find(text);
    await setup.mockMouse.moveTo(x + dx, y);
    await setup.mockMouse.click(x + dx, y, button);
    await settle();
  };
  const rightClick = (text: string, dx = 0) => click(text, dx, MouseButtons.RIGHT);
  const select = async (text: string) => {
    const { x, y } = find(text);
    await setup.mockMouse.drag(x, y, x + text.length - 1, y);
    await settle();
  };

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    setClipboard(memoryClipboard());
    useEditorStore.getState().closeAll();
    useTreeStore.getState().openFolder(project);
    useNavigationStore.setState({ activeTab: "files", lastTab: "files" });
    useSearchStore.setState(NEW_SEARCH);
    useViewStore.setState({ view: "code-tree" });
    setup = await createAppRenderer({ width: 110, height: 24, exitOnCtrlC: false });
    root = createRoot(setup.renderer);
    act(() => root.render(<App onExit={() => {}} />));
    await run(() => {
      useEditorStore.getState().open(file);
      useFocusStore.setState({ focused: "editor" });
    });
  });
  afterEach(() => {
    act(() => {
      useContextMenuStore.getState().closeMenu();
      useErrorStore.getState().closeError();
      root.unmount();
    });
    setup.renderer.destroy();
  });
  afterAll(() => {
    setClipboard(memoryClipboard());
    useEditorStore.getState().closeAll();
    useNavigationStore.setState({ activeTab: "files", lastTab: "files" });
    useSearchStore.setState(NEW_SEARCH);
    useTreeStore.getState().openFolder(process.cwd());
  });

  it("copies, cuts and pastes a selection in the editor, each in one undo step", async () => {
    await select("first");
    const selected = setup.renderer.getSelection()!.getSelectedText();
    expect(selected).toContain("first");
    await send(COPY);
    expect(await readClipboard()).toBe(selected);
    expect(content()).toBe(TEXT);
    await send(CUT);
    expect(await readClipboard()).toBe(selected);
    expect(content()).toBe(TEXT.replace(selected, ""));
    await send(PASTE, PASTE);
    expect(content()).toBe(TEXT.replace(selected, selected + selected));
    await send(UNDO);
    expect(content()).toBe(TEXT);
    await send(UNDO, UNDO);
    expect(content()).toBe(TEXT);
  });

  it("copies the whole line without a selection, and pastes it above", async () => {
    await click("second", 3);
    await send(COPY);
    expect(await readClipboard()).toBe("second 👩‍👩‍👧 ö\n");
    await send(PASTE);
    expect(content()).toBe("first line\nsecond 👩‍👩‍👧 ö\nsecond 👩‍👩‍👧 ö\nlast");
    await setup.mockInput.typeText("X");
    await settle();
    expect(content()).toBe("first line\nsecond 👩‍👩‍👧 ö\nsecXond 👩‍👩‍👧 ö\nlast");
    // The same text from elsewhere goes where the caret is.
    await run(() => void writeClipboard("a\n"));
    await send(PASTE);
    expect(content()).toContain("secXa\nond");
  });

  it("cuts lines, also the last one", async () => {
    await click("last", 2);
    await send(CUT);
    expect(content()).toBe("first line\nsecond 👩‍👩‍👧 ö");
    expect(await readClipboard()).toBe("last\n");
    await click("first", 1);
    await send(CUT);
    expect(content()).toBe("second 👩‍👩‍👧 ö");
    await send(CUT);
    expect(content()).toBe("");
    await send(UNDO, UNDO, UNDO);
    expect(content()).toBe(TEXT);
  });

  it("selects everything, also with emoji", async () => {
    await send(ALL, CUT);
    expect(await readClipboard()).toBe(TEXT);
    expect(content()).toBe("");
    await send(PASTE);
    expect(content()).toBe(TEXT);
  });

  it("has a context menu in the editor, which keeps the selection under the pointer", async () => {
    await select("first");
    const selected = setup.renderer.getSelection()!.getSelectedText();
    await rightClick("first", 2);
    expect(menuIds()).toEqual(["cut", "copy", "paste", "select-all"]);
    await click("Cut");
    expect(menuIds()).toBeNull();
    expect(content()).toBe(TEXT.replace(selected, ""));
    // Elsewhere, it moves the caret.
    await rightClick("last", 2);
    await click("Paste");
    expect(content()).toEndWith(`la${selected}st`);
    expect(useFocusStore.getState().focused).toBe("editor");
    await rightClick("last".slice(0, 2));
    await click("Select All");
    await click("Edit");
    await click("Copy");
    expect(await readClipboard()).toBe(content()!);
  });

  it("does not touch a text or the clipboard while the file tree has the focus", async () => {
    await run(() => void writeClipboard("kept"));
    await run(() => useFocusStore.setState({ focused: "navigation" }));
    await send(COPY, CUT, PASTE);
    expect(content()).toBe(TEXT);
    expect(await readClipboard()).toBe("kept");
    await send(ALL);
    expect(useSelectionStore.getState().selected.size).toBeGreaterThan(1);
    await rightClick("b.ts");
    // The open folder is selected too, so nothing can be deleted.
    expect(menuIds()).toEqual(["open", "move"]);
  });

  it("works in the search fields, without copying lines", async () => {
    await run(() => {
      useNavigationStore.setState({ activeTab: "search", lastTab: "search" });
      useFocusStore.setState({ focused: "navigation" });
    });
    const query = () => useSearchStore.getState().options.query;
    await setup.mockInput.typeText("words");
    await settle();
    await send(COPY, CUT);
    expect(await readClipboard()).toBe("");
    expect(query()).toBe("words");
    await rightClick("words");
    expect(menuIds()).toEqual(["paste", "select-all"]);
    await click("Select All");
    await send(CUT);
    expect(query()).toBe("");
    await send(PASTE, PASTE);
    expect(query()).toBe("wordswords");
    await send(UNDO);
    expect(query()).toBe("words");
    expect(content()).toBe(TEXT);
  });

  it("says so if the clipboard does not work", async () => {
    const fail = () => Promise.reject(new Error("no"));
    setClipboard({ read: fail, write: fail, close: fail });
    await send(PASTE);
    expect(content()).toBe(TEXT);
    expect(useErrorStore.getState().error?.text).toContain("could not be read");
    await run(() => useErrorStore.getState().closeError());
    await send(COPY);
    expect(useErrorStore.getState().error?.text).toContain("could not be copied");
  });

  describe("in agent mode", () => {
    beforeEach(async () => {
      useAgentStore.setState({ connect: () => Promise.resolve(), status: "connected", modelKey: "p/m" });
      await run(() => {
        useNavigationStore.setState({ activeTab: "agent", lastTab: "agent" });
        useFocusStore.setState({ focused: "agent-input" });
      });
    });
    afterEach(() => {
      useAgentStore.setState({ ...NO_CONNECTION, connect });
      useConversationStore.setState({ items: [] });
    });

    it("works in the input", async () => {
      await setup.mockInput.typeText("one two");
      await settle();
      await send(ALL, CUT);
      expect(usePromptStore.getState().text).toBe("");
      await rightClick("Ask anything", 3);
      await click("Paste");
      expect(usePromptStore.getState().text).toBe("one two");
      expect(content()).toBe(TEXT);
    });

    it("only copies from the output", async () => {
      await run(() =>
        useConversationStore.setState({
          items: [
            { kind: "user", id: "1", text: "my question" },
            { kind: "tool", id: "2", name: "read", detail: "a.ts", status: "done", error: "" },
          ] as never,
        }),
      );
      await rightClick("my question");
      expect(menuIds()).toBeNull();
      const [from, to] = [find("my question"), find("read a.ts")];
      await setup.mockMouse.drag(from.x, from.y, to.x + "read a.ts".length - 1, to.y);
      await settle();
      expect(useFocusStore.getState().focused).toBe("agent-output");
      await send(COPY);
      expect(await readClipboard()).toBe("my question\nread a.ts");
      const mark = find("✓ read");
      await setup.mockMouse.drag(mark.x, mark.y, mark.x + "✓ read a.ts".length - 1, mark.y);
      await settle();
      await rightClick("read");
      expect(menuIds()).toEqual(["copy"]);
      await click("Copy");
      expect(await readClipboard()).toBe("✓ read a.ts");
      await send(CUT, PASTE);
      expect(usePromptStore.getState().text).toBe("");
    });
  });
});
