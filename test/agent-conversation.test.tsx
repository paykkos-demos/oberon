import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import { act } from "react";
import { createRoot } from "@opentui/react";
import { createTestRenderer, type TestRendererSetup } from "@opentui/core/testing";
import { disconnectAgent, useAgentStore } from "../src/agent/agent-store";
import { NO_CONVERSATION, useConversationStore } from "../src/agent/conversation-store";
import { askBeforeChanges } from "../src/agent/session-permissions";
import { App } from "../src/app/App";
import { useFocusStore } from "../src/app/focus-store";
import { useViewStore } from "../src/app/view-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { useMenuBarStore } from "../src/menus/menu-bar-store";
import { useNavigationStore } from "../src/navigation/navigation-store";
import { useOverlayStore } from "../src/shared/overlay-store";
import { fakeOpencode } from "./utils/fake-opencode";
import { createTempProject } from "./utils/temp-project";

describe("conversation with the agent", () => {
  let fake: ReturnType<typeof fakeOpencode>;
  let project: string;
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  const settle = async (ms = 60) => {
    await Bun.sleep(ms);
    await setup.flush();
  };
  const lines = () => setup.captureCharFrame().split("\n");
  const inputTop = () => lines().findIndex((line) => line.includes(" input "));
  /** The texts of the output, without empty lines. */
  const output = () =>
    lines().slice(2, inputTop() - 2)
      .map((line) => line.slice(50, 119).replace(/[▲▼█]/g, "").trim())
      .filter((line) => line !== "");
  const input = () => lines().slice(inputTop() + 1, inputTop() + 5).map((line) => line.slice(50, 119)).join("\n");
  const waitFor = async (isReady: () => boolean) => {
    for (let i = 0; i < 60 && !isReady(); i++) await settle();
    expect(isReady(), `${output().join("\n")}\n${input()}`).toBe(true);
  };
  const clickAt = async (text: string, fromColumn: number) => {
    const y = lines().findIndex((line) => line.slice(fromColumn).includes(text));
    expect(y, text).toBeGreaterThan(0);
    await setup.mockMouse.click(lines()[y].indexOf(text, fromColumn) + 1, y);
    await settle();
  };
  const click = (text: string) => clickAt(text, 49);
  const type = async (text: string) => {
    await setup.mockInput.typeText(text);
    await settle();
  };
  const say = async (text: string) => {
    await type(text);
    setup.mockInput.pressEnter();
    await settle();
  };
  const isRunning = () => useConversationStore.getState().isRunning;

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    fake = fakeOpencode();
    project = fs.realpathSync(createTempProject());
    disconnectAgent();
    useConversationStore.setState(NO_CONVERSATION);
    useTreeStore.getState().openFolder(project);
    useViewStore.setState({ view: "code-tree" });
    useFocusStore.setState({ focused: "agent-input" });
    useNavigationStore.setState({ activeTab: "agent", lastTab: "agent" });
    setup = await createTestRenderer({ width: 120, height: 36, kittyKeyboard: true });
    root = createRoot(setup.renderer);
    act(() => root.render(<App onExit={() => {}} />));
    await waitFor(() => useAgentStore.getState().status === "connected");
    await settle();
  });
  afterEach(() => {
    act(() => root.unmount());
    setup.renderer.destroy();
    disconnectAgent();
    useConversationStore.setState(NO_CONVERSATION);
    useNavigationStore.setState({ activeTab: "files", lastTab: "files" });
    fake.restore();
    fs.rmSync(project, { recursive: true, force: true });
  });
  afterAll(() => {
    useTreeStore.getState().openFolder(process.cwd());
    useViewStore.setState({ view: "welcome" });
    useFocusStore.setState({ focused: "navigation" });
  });

  it("sends with Enter and with the button, to the chosen model in one session", async () => {
    await say("hello");
    await waitFor(() => output().includes("You said **hello**."));
    expect(output()).toEqual(["hello", "▸ Thoughts", "You said **hello**."]);
    expect(input()).toContain("Ask anything");
    act(() => useAgentStore.getState().selectModel("zed/z1"));
    await type("again");
    await click("Send");
    await waitFor(() => output().includes("You said **again**."));
    expect(fake.requests()).toEqual([
      `POST session ${JSON.stringify({
        location: { directory: project },
        model: { providerID: "acme", id: "b" },
        agent: "build",
        permissions: askBeforeChanges(),
      })}`,
      'POST prompt {"text":"hello"}',
      'POST model {"model":{"providerID":"zed","id":"z1"}}',
      'POST prompt {"text":"again"}',
    ]);
    await click("Thoughts");
    expect(output()).toContain("The user said something.");
  });

  it("makes a new line with Shift+Enter, and sends no empty text", async () => {
    await say("  ");
    expect(output()).toEqual(["no output yet"]);
    await type("one");
    setup.mockInput.pressEnter({ shift: true });
    await type("two");
    expect(input()).toMatch(/one.*\n.*two/);
    expect(useConversationStore.getState().items).toEqual([]);
  });

  it("shows text while it arrives, can be stopped, and keeps what is typed meanwhile", async () => {
    await say("wait");
    await waitFor(() => output().includes("Once upon"));
    expect(input()).toContain("Stop");
    await say("next");
    expect(input()).toContain("next");
    await click("Stop");
    await waitFor(() => !isRunning());
    expect(output()).toEqual(["wait", "Once upon", "Stopped."]);
    expect(input()).toMatch(/next[^]*Send/);
  });

  it("shows why the agent failed", async () => {
    await say("fail");
    await waitFor(() => output().includes("The model is not available."));
    expect(isRunning()).toBe(false);
  });

  it("asks in a modal before a change, which can only be denied", async () => {
    await say("edit");
    await waitFor(() => setup.captureCharFrame().includes(" permission "));
    expect(setup.captureCharFrame()).toContain("The agent wants to change files:");
    expect(useOverlayStore.getState().overlays).toHaveLength(1);
    const isOpen = () => setup.captureCharFrame().includes(" permission ");

    // Neither a click outside, nor a key, nor the disabled button closes it or reaches the app.
    await setup.mockMouse.click(80, inputTop() + 1);
    await setup.mockMouse.click(3, 0);
    await type("typed");
    await setup.mockInput.pasteBracketedText("pasted");
    setup.mockInput.pressEscape();
    setup.mockInput.pressEnter();
    await click("Allow");
    await settle(150);
    expect(isOpen()).toBe(true);
    expect(useMenuBarStore.getState().open).toBe(false);
    expect(fake.requests().at(-1)).toStartWith("POST prompt");

    await click("Deny");
    await waitFor(() => !isRunning());
    expect(isOpen()).toBe(false);
    expect(useOverlayStore.getState().overlays).toHaveLength(0);
    expect(output()).toEqual([
      "edit", "✗ write a.txt", "Not allowed.",
      "Allow edit?", "a.txt", "@@ -1 +1 @@", "-old", "+new", "Denied.", "Done.",
    ]);
    expect(fake.requests().at(-1)).toStartWith('POST permission {"decision":"reject","message":');
    expect(input()).toContain("Ask anything");
  });

  it("closes an open menu when a modal comes up", async () => {
    await type("edit");
    setup.mockInput.pressEnter();
    act(() => useMenuBarStore.getState().openMenu());
    expect(useMenuBarStore.getState().open).toBe(true);
    await waitFor(() => setup.captureCharFrame().includes(" permission "));
    await settle();
    expect(useMenuBarStore.getState().open).toBe(false);
  });

  it("resets the session after a question", async () => {
    const reset = () => clickAt("Reset session", 0);
    await reset();
    expect(useConversationStore.getState().isResetAsked).toBe(false);
    // The click focused the tab, so the input needs the focus again.
    await click("Ask anything");
    await say("wait");
    await waitFor(() => output().includes("Once upon"));
    await reset();
    expect(setup.captureCharFrame()).toContain("Are you sure?");
    await click("No");
    expect(output()).toContain("Once upon");
    expect(isRunning()).toBe(true);

    await reset();
    await click("Yes");
    await waitFor(() => output().includes("no output yet"));
    await waitFor(() => fake.requests().at(-1)!.startsWith("DELETE session"));
    expect(isRunning()).toBe(false);
    await click("Ask anything");
    await say("hello");
    await waitFor(() => output().includes("You said **hello**."));
    expect(output()[0]).toBe("hello");
    expect(fake.requests().filter((line) => line.startsWith("POST session"))).toHaveLength(2);
  });

  it("asks the fields of a question one by one, and takes typed answers from the input", async () => {
    await say("ask");
    await waitFor(() => output().includes("Which color?"));
    expect(input()).toContain("Type your answer");
    await click("Red");
    expect(output()).toContain("Which color? Red");
    // The click went to the output, so the input needs the focus again.
    await click("Type your answer");
    await say("dark");
    expect(output()).toContain("Which red? dark");
    expect(output()).toContain("☐ Small");
    expect(input()).toContain("Stop");
    await click("Large");
    expect(output()).toContain("☑ Large");
    await click("Continue");
    await waitFor(() => !isRunning());
    expect(output()).toEqual(["ask", "Which color? Red", "Which red? dark", "Which sizes? Large", "Thanks."]);
    expect(fake.requests().at(-1)).toBe('POST form {"answer":{"color":"r","shade":"dark","sizes":["l"]}}');
  });

  it("can dismiss a question", async () => {
    await say("ask");
    await waitFor(() => output().includes("› Dismiss"));
    await click("Dismiss");
    await waitFor(() => !isRunning());
    expect(output()).toEqual(["ask", "Not answered.", "Thanks."]);
    expect(fake.requests().at(-1)).toStartWith("DELETE form");
  });

  it("follows new text, but not after scrolling up", async () => {
    for (const text of ["m1", "m2", "m3", "m4", "m5"]) {
      await say(text);
      await waitFor(() => !isRunning() && output().at(-1) === `You said **${text}**.`);
    }
    expect(output()).not.toContain("m1");
    for (let i = 0; i < 30; i++) await setup.mockMouse.scroll(80, 10, "up");
    await settle();
    expect(output()[0]).toBe("m1");
    act(() => useFocusStore.setState({ focused: "agent-input" }));
    await settle();
    await say("m6");
    await waitFor(() => !isRunning());
    expect(output()[0]).toBe("m1");
  });

  it("starts over in another folder, and stops waiting when opencode ends", async () => {
    await say("wait");
    await waitFor(() => output().includes("Once upon"));
    process.kill(fake.pid());
    await waitFor(() => useAgentStore.getState().status === "disconnected");
    expect(isRunning()).toBe(false);
    expect(output()).toContain("Once upon");
    await say("lost");
    expect(input()).toContain("lost");
    act(() => useTreeStore.getState().openFolder(`${project}/alpha`));
    await waitFor(() => output().includes("no output yet"));
  });
});
