import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { rgbToHex } from "@opentui/core";
import { createRoot } from "@opentui/react";
import type { TestRendererSetup } from "@opentui/core/testing";
import { NO_CONNECTION, useAgentStore } from "../src/agent/agent-store";
import { NO_CONVERSATION, useConversationStore } from "../src/agent/conversation-store";
import { DEFAULT_INPUT_HEIGHT, useInputHeightStore } from "../src/agent/input-height-store";
import { useModelMenuStore } from "../src/agent/model-menu-store";
import { App } from "../src/app/App";
import { useFocusStore } from "../src/app/focus-store";
import { useNavigationWidthStore } from "../src/app/navigation-width-store";
import { useViewStore } from "../src/app/view-store";
import { useEditorStore } from "../src/editor/editor-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { useNavigationStore } from "../src/navigation/navigation-store";
import { DEFAULT_NAVIGATION_WIDTH } from "../src/shared/layout";
import { palette } from "../src/shared/theme";
import { useOverlayStore } from "../src/shared/overlay-store";
import { createAppRenderer } from "./utils/app-renderer";
import { createTempProject } from "./utils/temp-project";

const models = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ key: `p/m${i}`, name: `Model ${i}`, provider: "Acme" }));

describe("agent mode", () => {
  const { connect } = useAgentStore.getState();
  let project: string;
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;
  let attempts: string[];

  const settle = async (ms = 110) => {
    await Bun.sleep(ms);
    await setup.flush();
  };
  const frame = () => setup.captureCharFrame();
  const lines = () => frame().split("\n");
  /** The rows of the tab's content, without frames and icons. */
  const tab = () => lines().slice(2, 28).map((line) => line.slice(9, DEFAULT_NAVIGATION_WIDTH - 1).trim());
  const right = () => lines().map((line) => line.slice(DEFAULT_NAVIGATION_WIDTH + 1));
  const clickAt = async (x: number, y: number) => {
    await setup.mockMouse.click(x, y);
    await settle();
  };
  const click = async (text: string) => {
    const y = lines().findIndex((line) => line.includes(text));
    expect(y).toBeGreaterThan(0);
    await clickAt(lines()[y].indexOf(text) + 1, y);
  };
  const clickTab = (index: number) => clickAt(4, 3 + 3 * index);
  const press = async (key: Parameters<TestRendererSetup["mockInput"]["pressKey"]>[0]) => {
    setup.mockInput.pressKey(key);
    await settle();
  };
  const connected = (count: number) =>
    act(() => useAgentStore.setState({ status: "connected", error: null, models: models(count), modelKey: "p/m1" }));
  const focused = () => useFocusStore.getState().focused;
  const inputTop = () => lines().findIndex((line) => line.includes(" input "));
  const isCaretVisible = () => setup.renderer.getCursorState().visible;

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    project = createTempProject();
    attempts = [];
    useEditorStore.getState().closeAll();
    useTreeStore.getState().openFolder(project);
    useViewStore.setState({ view: "code-tree" });
    useFocusStore.setState({ focused: "navigation" });
    useNavigationStore.setState({ activeTab: "files", lastTab: "files" });
    useNavigationWidthStore.setState({ navigationWidth: DEFAULT_NAVIGATION_WIDTH });
    useAgentStore.setState({
      ...NO_CONNECTION,
      connect: (folder) => {
        attempts.push(folder);
        useAgentStore.setState({ root: folder });
        return Promise.resolve();
      },
    });
    setup = await createAppRenderer({ width: 120, height: 32, kittyKeyboard: true });
    root = createRoot(setup.renderer);
    act(() => root.render(<App onExit={() => {}} />));
    await settle();
  });
  afterEach(() => {
    act(() => root.unmount());
    setup.renderer.destroy();
    fs.rmSync(project, { recursive: true, force: true });
    useModelMenuStore.setState({ open: false });
    useInputHeightStore.setState({ inputHeight: DEFAULT_INPUT_HEIGHT });
    useAgentStore.setState({ ...NO_CONNECTION, connect });
    useConversationStore.setState(NO_CONVERSATION);
    useNavigationStore.setState({ activeTab: "files", lastTab: "files" });
    useEditorStore.getState().closeAll();
  });
  afterAll(() => {
    useTreeStore.getState().openFolder(process.cwd());
    useViewStore.setState({ view: "welcome" });
  });

  it("centers the buttons of the tab", async () => {
    const offset = (label: string) => {
      const line = lines().find((each) => each.includes(label)) ?? "";
      return Math.abs(line.indexOf(label) + label.length / 2 - (9 + DEFAULT_NAVIGATION_WIDTH - 1) / 2);
    };
    await clickTab(3);
    expect(offset("Try to connect")).toBeLessThanOrEqual(0.5);
    connected(2);
    await settle();
    expect(offset("Reset session")).toBeLessThanOrEqual(0.5);
  });

  it("shows output and input instead of the editor, also while the navigation panel is collapsed", async () => {
    expect(frame()).toContain(" code editor ");
    await clickTab(3);
    for (const isCollapsed of [false, true]) {
      if (isCollapsed) await clickTab(3);
      expect(useNavigationStore.getState().activeTab).toBe(isCollapsed ? null : "agent");
      expect(frame()).not.toContain(" code editor ");
      expect(lines()[1]).toContain(" output ");
      // Four lines and the frame, right above the status bar.
      expect(inputTop()).toBe(32 - 1 - 6);
    }
    await clickTab(0);
    await clickTab(0);
    expect(useNavigationStore.getState().activeTab).toBeNull();
    expect(frame()).toContain(" code editor ");
    expect(frame()).not.toContain(" output ");
  });

  it("keeps the scroll position and the edits of the code editor", async () => {
    const file = path.join(project, "long.txt");
    fs.writeFileSync(file, Array.from({ length: 80 }, (_, i) => `row ${i}`).join("\n"));
    act(() => useEditorStore.getState().open(file));
    await settle();
    await click("row 3");
    await setup.mockInput.typeText("edited ");
    for (let i = 0; i < 10; i++) await setup.mockMouse.scroll(80, 15, "down");
    await settle();
    const before = right();
    expect(before.join("\n")).not.toContain("row 3 ");
    await clickTab(3);
    await clickTab(0);
    await clickAt(80, 20);
    expect(right()).toEqual(before);
    expect(useEditorStore.getState().tabs[0].content).toContain("edited ");
  });

  it("connects when agent mode is first opened, and again for another folder", async () => {
    expect(attempts).toEqual([]);
    await clickTab(3);
    await clickTab(0);
    await clickTab(3);
    expect(attempts).toEqual([project]);
    act(() => useTreeStore.getState().openFolder(path.join(project, "alpha")));
    await settle();
    expect(attempts).toEqual([project, path.join(project, "alpha")]);
  });

  it("explains what is needed, and shows an error one line below the button", async () => {
    await clickTab(3);
    expect(tab().join(" ")).toContain("Agent mode uses opencode. It has to be installed and configured separately.");
    expect(tab().join("\n")).not.toContain("Model");
    act(() => useAgentStore.setState({ error: "opencode was not found." }));
    await settle();
    const button = tab().findIndex((line) => line.includes("Try to connect"));
    expect(tab()[button + 1]).toMatch(/^╰─+╯$/);
    expect(tab().slice(button + 2, button + 4)).toEqual(["", "opencode was not found."]);
    await click("Try to connect");
    expect(attempts).toHaveLength(2);
  });

  it("only explains what is needed while there is no connection", async () => {
    const info = "has to be installed";
    await clickTab(3);
    expect(tab().join(" ")).toContain(info);
    act(() => useAgentStore.setState({ status: "connecting" }));
    await settle();
    expect(tab().join(" ")).not.toContain(info);
    connected(2);
    await settle();
    expect(tab().join(" ")).toContain("Connected to opencode");
    expect(tab().join(" ")).not.toContain(info);
    act(() => useAgentStore.setState({ status: "disconnected", error: "opencode has stopped.", models: [] }));
    await settle();
    expect(tab().join(" ")).toContain(info);
  });

  it("asks for a provider if there are no models", async () => {
    await clickTab(3);
    connected(0);
    await settle();
    expect(tab().join(" ")).toContain("opencode has no models.");
    expect(frame()).toContain("Try to connect");
    expect(tab()).not.toContain("Model");
  });

  it("chooses a model with the mouse and with the keys", async () => {
    await clickTab(3);
    connected(4);
    await settle();
    expect(frame()).not.toContain("Try to connect");
    const label = tab().indexOf("Model");
    expect(tab()[label + 1]).toMatch(/^Model 1 +▾$/);

    await click("Model 1");
    expect(useOverlayStore.getState().overlays).toHaveLength(1);
    expect(tab()[label + 2]).toStartWith("╭");
    await click("Model 3");
    expect(tab()[label + 1]).toMatch(/^Model 3 +▾$/);

    await click("Model 3");
    await press("ARROW_UP");
    await press("RETURN");
    expect(useAgentStore.getState().modelKey).toBe("p/m2");

    await click("Model 2");
    await press("ARROW_UP");
    await press("ESCAPE");
    expect(useModelMenuStore.getState().open).toBe(false);
    await click("Model 2");
    await clickAt(100, 10);
    expect(useModelMenuStore.getState().open).toBe(false);
    expect(useAgentStore.getState().modelKey).toBe("p/m2");
    expect(focused()).toBe("navigation");
  });

  it("scrolls through many models", async () => {
    await clickTab(3);
    connected(40);
    await settle();
    await click("Model 1");
    expect(frame()).toContain("Model 11 ");
    expect(frame()).not.toContain("Model 12 ");
    for (let i = 0; i < 13; i++) setup.mockInput.pressKey("ARROW_DOWN");
    await settle();
    expect(frame()).toContain("Model 14 ");
    await press("RETURN");
    expect(useAgentStore.getState().modelKey).toBe("p/m14");
    await click("Model 14");
    expect(frame().match(/Model 14 /g)).toHaveLength(2);
  });

  it("focuses the output and the input like other panels, and only types into the input", async () => {
    await clickTab(3);
    await clickAt(80, 10);
    expect(focused()).toBe("agent-output");
    await setup.mockInput.typeText("lost");
    await clickAt(80, inputTop() + 2);
    expect(focused()).toBe("agent-input");
    await setup.mockInput.typeText("hello");
    await settle();
    expect(right()[inputTop() + 1]).toContain("hello");
    expect(frame()).not.toContain("lost");
    expect(isCaretVisible()).toBe(true);
    await clickTab(0);
    expect(isCaretVisible()).toBe(false);
    await clickTab(3);
    expect(right()[inputTop() + 1]).toContain("hello");
  });

  describe("the bar between output and input", () => {
    const X = 70;
    const drag = async (from: number, ...to: number[]) => {
      await setup.mockMouse.pressDown(X, from);
      for (const y of to) await setup.mockMouse.emitMouseEvent("drag", X, y);
      await settle();
    };
    const barColor = (y: number) => {
      let column = 0;
      const span = setup.captureSpans().lines[y].spans.find((each) => (column += each.width) > X)!;
      return rgbToHex(span.bg).toLowerCase();
    };

    it("looks like the background until the pointer is on it", async () => {
      await clickTab(3);
      const y = inputTop() - 1;
      expect(barColor(y)).toBe(palette.background);
      await setup.mockMouse.moveTo(X, y);
      await settle();
      expect(barColor(y)).toBe(palette.surfaceHover);
      expect(frame().match(/↕/g)).toHaveLength(1);
      expect(lines()[y]).toContain("↕");
      await setup.mockMouse.moveTo(X, y - 5);
      await settle();
      expect(barColor(y)).toBe(palette.background);
      expect(frame()).not.toContain("↕");
    });

    it("follows the pointer up and down, keeps the focus, and stops while both panels are usable", async () => {
      await clickTab(3);
      await drag(inputTop() - 1, 20, 15);
      expect(inputTop()).toBe(16);
      expect(barColor(15)).toBe(palette.surfaceHover);
      await setup.mockMouse.emitMouseEvent("drag", X, 0);
      await settle();
      // The output keeps three lines and its frame.
      expect(inputTop()).toBe(1 + 5 + 1);
      await setup.mockMouse.emitMouseEvent("drag", X, 31);
      await settle();
      // The input keeps four lines and its frame, above the status bar. The button still fits.
      expect(inputTop()).toBe(32 - 1 - 6);
      expect(lines()[inputTop() + 3]).toContain("│   Send   │");
      await setup.mockMouse.release(X, 31);
      await setup.mockMouse.moveTo(X, 10);
      await settle();
      expect(inputTop()).toBe(32 - 1 - 6);
      expect(focused()).toBe("navigation");
    });

    it("keeps the chosen height through other tabs and low windows", async () => {
      await clickTab(3);
      await drag(inputTop() - 1, 12);
      await setup.mockMouse.release(X, 12);
      await clickTab(0);
      await clickTab(3);
      expect(inputTop()).toBe(13);
      setup.resize(120, 18);
      await settle();
      expect(inputTop()).toBe(1 + 5 + 1);
      expect(lines()[16]).toContain("╰");
      setup.resize(120, 32);
      await settle();
      expect(inputTop()).toBe(13);
    });
  });

  it("keeps the input in place when the width changes after a conversation", async () => {
    await clickTab(3);
    act(() => useConversationStore.setState({
      items: [
        { kind: "user", id: "1", text: "hello" },
        { kind: "text", id: "2", text: "Hello! How can I help you with this project? ".repeat(3), isDone: true },
      ],
    }));
    await settle();
    expect(inputTop()).toBe(32 - 1 - 6);
    let bar = DEFAULT_NAVIGATION_WIDTH;
    for (const x of [bar + 1, 80, 90, 40, 30]) {
      await setup.mockMouse.drag(bar, 10, x, 10);
      await settle();
      bar = useNavigationWidthStore.getState().navigationWidth;
      expect(bar).toBe(x);
      expect(inputTop()).toBe(32 - 1 - 6);
    }
    await clickTab(3);
    expect(inputTop()).toBe(32 - 1 - 6);
    setup.resize(90, 28);
    await settle();
    expect(inputTop()).toBe(28 - 1 - 6);
  });

  it("has a button at the lower right of the input, which the text never reaches", async () => {
    await clickTab(3);
    const row = () => lines()[inputTop() + 3];
    expect(row()).toMatch(/│ {3}Send {3}│ │$/);
    const left = row().indexOf("│   Send");
    await click("Send");
    expect(focused()).toBe("agent-input");
    await setup.mockInput.typeText("words ".repeat(100));
    await settle();
    expect(row()).toMatch(/│ {3}Send {3}│ │$/);
    for (const line of lines().slice(inputTop() + 1, inputTop() + 5)) expect(line.slice(left)).not.toContain("w");
    expect(lines()[inputTop() + 1].slice(0, left)).toMatch(/words.*▲ $/);
  });

  it("shows an example in the input until something is typed", async () => {
    const example = 'Ask anything… "What is the tech stack of this project?"';
    // It wraps like the text does.
    const text = () =>
      right().slice(inputTop() + 1, inputTop() + 3).map((line) => line.slice(1, 56).trim()).join(" ").trim();
    await clickTab(3);
    expect(text()).toBe(example);
    await clickAt(80, inputTop() + 2);
    expect(text()).toBe(example);
    await setup.mockInput.typeText("h");
    await settle();
    expect(frame()).not.toContain("Ask anything");
    await press("BACKSPACE");
    expect(text()).toBe(example);
  });

  it("wraps long lines in the input, scrolls up and down, and keeps track of the caret", async () => {
    await clickTab(3);
    await clickAt(80, inputTop() + 2);
    await setup.mockInput.typeText("words ".repeat(30));
    await settle();
    expect(right().slice(inputTop() + 1, inputTop() + 5).filter((line) => line.includes("words"))).toHaveLength(4);
    expect(right().slice(inputTop()).join("")).not.toMatch(/[▲▼◀▶]/);

    await setup.mockInput.typeText("words ".repeat(60));
    await settle();
    expect(right().slice(inputTop()).join("")).toMatch(/▲.*▼/s);
    expect(right().slice(inputTop()).join("")).not.toMatch(/[◀▶]/);
    // The caret is at the end of the only line, far below its first row.
    expect(isCaretVisible()).toBe(true);
    for (let i = 0; i < 12; i++) await setup.mockMouse.scroll(80, inputTop() + 2, "up");
    await settle();
    expect(isCaretVisible()).toBe(false);
    await press("HOME");
    expect(isCaretVisible()).toBe(true);
    for (let i = 0; i < 12; i++) await setup.mockMouse.scroll(80, inputTop() + 2, "down");
    await settle();
    expect(isCaretVisible()).toBe(false);
  });
});
