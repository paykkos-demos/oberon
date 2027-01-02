import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import { act } from "react";
import { rgbToHex } from "@opentui/core";
import { createRoot } from "@opentui/react";
import type { TestRendererSetup } from "@opentui/core/testing";
import { disconnectAgent, useAgentStore } from "../src/agent/agent-store";
import { TYPING_PAUSE_MS } from "../src/agent/use-shift-held";
import { NO_CONVERSATION, useConversationStore } from "../src/agent/conversation-store";
import type { OutputItem } from "../src/agent/output-items";
import { askBeforeChanges } from "../src/agent/session-permissions";
import { lampShades } from "../src/shared/WorkingLight";
import { App } from "../src/app/App";
import { useFocusStore } from "../src/app/focus-store";
import { useViewStore } from "../src/app/view-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { useMenuBarStore } from "../src/menus/menu-bar-store";
import { useNavigationStore } from "../src/navigation/navigation-store";
import { palette } from "../src/shared/theme";
import { useOverlayStore } from "../src/shared/overlay-store";
import { fakeOpencode } from "./utils/fake-opencode";
import { createAppRenderer } from "./utils/app-renderer";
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
    lines().slice(2, inputTop() - 1)
      .map((line) => line.slice(49, 119).replace(/[▲▼█]/g, "").trim())
      .filter((line) => line !== "");
  const input = () => lines().slice(inputTop() + 1, inputTop() + 5).map((line) => line.slice(49, 119)).join("\n");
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
    setup.mockInput.pressEnter({ shift: true });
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
    setup = await createAppRenderer({ width: 120, height: 36, kittyKeyboard: true });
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

  it("sends with Shift+Enter and with the button, to the chosen model in one session", async () => {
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

  it("makes a new line with Enter, and sends no empty text", async () => {
    await say("  ");
    expect(output()).toEqual(["no output yet"]);
    await type("one");
    setup.mockInput.pressEnter();
    await type("two");
    expect(input()).toMatch(/one.*\n.*two/);
    expect(useConversationStore.getState().items).toEqual([]);
  });

  it("shows text while it arrives, can be stopped, and keeps what is typed meanwhile", async () => {
    await say("wait");
    await waitFor(() => output().includes("Once upon"));
    expect(input()).toContain("Stop");
    // The light runs while the agent works.
    const light = () =>
      setup.captureSpans().lines[inputTop() + 1].spans.filter(({ text }) => text.includes("■")).map(({ text, fg }) => text + rgbToHex(fg)).join();
    const before = light();
    expect(before).toContain("■");
    await settle(150);
    expect(light()).not.toBe(before);
    await type("next");
    expect(input()).toContain("next");
    setup.mockInput.pressEnter({ shift: true });
    await waitFor(() => !isRunning());
    expect(output()).toEqual(["wait", "Once upon", "Stopped."]);
    expect(input()).not.toContain("■");
    expect(input()).toMatch(/next[^]*Send/);
  });

  it("shows with Shift which button Shift+Enter presses, but not while typing", async () => {
    const SHIFT_DOWN = "\x1b[57441;2u";
    const SHIFT_UP = "\x1b[57441;1:3u";
    const send = async (bytes: string) => {
      setup.renderer.stdin.emit("data", Buffer.from(bytes));
      await settle();
    };
    /** Whether the frame of the button is orange. */
    const isOrange = () =>
      setup.captureSpans().lines[inputTop() + 2].spans.some(({ text, fg }) => text.includes("╭") && rgbToHex(fg) === palette.highlight);

    await send(SHIFT_DOWN);
    // There is nothing to send yet.
    expect(isOrange()).toBe(false);
    await send(SHIFT_UP);
    await type("wait");
    await send(SHIFT_DOWN);
    expect(isOrange()).toBe(false);
    await send(SHIFT_UP);
    await settle(TYPING_PAUSE_MS);
    await send(SHIFT_DOWN);
    expect(isOrange()).toBe(true);
    await send(SHIFT_UP);
    expect(isOrange()).toBe(false);
    // A capital letter is typed, and ends it.
    await send(`${SHIFT_DOWN}\x1b[97:65;2;65u`);
    expect(isOrange()).toBe(false);
    expect(input()).toContain("waitA");
    await click("no output yet");
    await send(SHIFT_DOWN);
    expect(isOrange()).toBe(false);
  });

  it("leaves the keyboard mode that can lose characters typed with Option before they arrive", async () => {
    const modes: number[] = [];
    const { renderer } = setup;
    const enable = renderer.enableKittyKeyboard.bind(renderer);
    renderer.enableKittyKeyboard = (flags = 0) => {
      modes.push(flags);
      enable(flags);
    };
    const send = async (bytes: string) => {
      renderer.stdin.emit("data", Buffer.from(bytes));
      await settle(TYPING_PAUSE_MS + 60);
    };
    await send("a");
    const strict = modes.at(-1);
    await send("\x1b[57443;3u");
    const normal = modes.at(-1);
    expect(normal).not.toBe(strict);
    // Option may still be held after the character.
    await send("@");
    expect(modes.at(-1)).toBe(normal);
    await send("b");
    expect(modes.at(-1)).toBe(strict);
    expect(input()).toContain("a@b");
    await click("no output yet");
    expect(modes.at(-1)).toBe(normal);
  });

  it("moves lights of any length from one end to the other and back in step, with a fading tail", () => {
    for (const count of [4, 12]) {
      /** Where the brightest lamp is, from 0 to 1. */
      const place = (lap: number) => {
        const shades = lampShades(lap, count);
        return shades.indexOf(Math.max(...shades)) / (count - 1);
      };
      expect([0, 0.5, 1, 7.5].map(place)).toEqual([0, 1, 0, 1]);
      for (const lap of [0.1, 0.2, 0.3, 0.4]) {
        // Never further behind than one lamp.
        expect(Math.abs(place(lap + 0.001) - 2 * lap)).toBeLessThan(1 / (count - 1));
        expect(Math.abs(place(1 - lap + 0.001) - 2 * lap)).toBeLessThan(1 / (count - 1));
      }
    }
    const [a, b, c, d] = lampShades(0.5, 4);
    expect(d === 1 && d > c && c > b && b >= a).toBe(true);
  });

  it("is finished only after an answer, not when stopped, failed or cut off", async () => {
    const isFinished = () => useConversationStore.getState().isFinished;
    const sayAndWait = async (text: string) => {
      await say(text);
      await waitFor(() => !isRunning());
    };
    await sayAndWait("hello");
    expect(isFinished()).toBe(true);
    await say("wait");
    expect(isFinished()).toBe(false);
    await waitFor(() => output().includes("Once upon"));
    await click("Stop");
    await waitFor(() => !isRunning());
    expect(isFinished()).toBe(false);
    await sayAndWait("hello");
    expect(isFinished()).toBe(true);
    await sayAndWait("fail");
    expect(isFinished()).toBe(false);
    await say("wait");
    await waitFor(() => output().includes("Once upon"));
    process.kill(fake.pid());
    await waitFor(() => !isRunning());
    expect(isFinished()).toBe(false);
  });

  it("shows why the agent failed", async () => {
    await say("fail");
    await waitFor(() => output().includes("The model is not available."));
    expect(isRunning()).toBe(false);
  });

  it("asks in a modal before a change, and goes on without it when it is denied", async () => {
    await say("edit");
    await waitFor(() => setup.captureCharFrame().includes(" permission "));
    expect(setup.captureCharFrame()).toContain("The agent wants to change files:");
    expect(useOverlayStore.getState().overlays).toHaveLength(1);
    const isOpen = () => setup.captureCharFrame().includes(" permission ");

    // Neither a click outside, nor a key closes it or reaches the app.
    await setup.mockMouse.click(80, inputTop() + 1);
    await setup.mockMouse.click(3, 0);
    await type("typed");
    await setup.mockInput.pasteBracketedText("pasted");
    setup.mockInput.pressEscape();
    setup.mockInput.pressEnter({ shift: true });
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

  const isAsked = () => setup.captureCharFrame().includes(" permission ");
  const decisions = () => fake.requests().filter((line) => line.includes("permission {"));
  /** The modal also covers a part of the left panel, and the output has an "Allow" too. */
  const pressAllow = () => clickAt("Allow   │", 30);
  const tickForAll = () => clickAt("Allow everything", 30);
  /** Sends a message when no modal is open, and waits for the next one. */
  const sayAndWaitForModal = async (text: string) => {
    act(() => useFocusStore.setState({ focused: "agent-input" }));
    await say(text);
    await waitFor(isAsked);
  };

  it("lets the agent go on with a change that is allowed, and asks again for the next one", async () => {
    await sayAndWaitForModal("edit");
    await pressAllow();
    await waitFor(() => !isRunning());
    expect(isAsked()).toBe(false);
    expect(output()).toEqual(["edit", "✓ write a.txt", "Allow edit?", "a.txt", "@@ -1 +1 @@", "-old", "+new", "Allowed.", "Done."]);
    expect(decisions()).toEqual(['POST permission {"decision":"once"}']);

    await sayAndWaitForModal("edit");
    // A tick does not count with Deny, nor for the next request.
    await tickForAll();
    expect(setup.captureCharFrame()).toContain("[x] Allow everything for this session");
    await click("Deny");
    await waitFor(() => !isRunning());
    await sayAndWaitForModal("edit");
    expect(setup.captureCharFrame()).toContain("[ ] Allow everything for this session");
  });

  it("allows everything for the session after the checkbox was ticked, until a reset", async () => {
    await sayAndWaitForModal("edit twice");
    await tickForAll();
    expect(decisions()).toEqual([]);
    await pressAllow();
    await waitFor(() => !isRunning());
    // The request of the other agent was open too.
    expect(decisions()).toEqual(['POST permission {"decision":"once"}', 'POST ses_2 permission {"decision":"once"}']);

    act(() => {
      useFocusStore.setState({ focused: "agent-input" });
      useMenuBarStore.getState().openMenu();
    });
    // No modal comes up, which would close the menu.
    act(() => void useConversationStore.getState().submit("edit"));
    await waitFor(() => !isRunning());
    expect(decisions()).toHaveLength(3);
    expect(useMenuBarStore.getState().open).toBe(true);
    act(() => useMenuBarStore.getState().closeMenu());

    act(() => useConversationStore.getState().reset());
    await waitFor(() => fake.requests().at(-1)!.startsWith("DELETE session"));
    await sayAndWaitForModal("edit");
    expect(decisions()).toHaveLength(3);
  });

  it("closes an open menu when a modal comes up", async () => {
    await type("edit");
    setup.mockInput.pressEnter({ shift: true });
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
    expect(input()).not.toContain("■");
    await click("Red");
    expect(output()).toContain("Which color? Red");
    // The click went to the output, so the input needs the focus again.
    await click("Type your answer");
    await say("dark");
    expect(output()).toContain("Which red? dark");
    expect(output()).toContain("[ ] Small");
    expect(input()).toContain("Stop");
    await click("Large");
    expect(output()).toContain("[x] Large");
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
    act(() => {
      const more: OutputItem = { kind: "text", id: "more", text: "More text.", isDone: true };
      useConversationStore.setState(({ items }) => ({ items: [...items, more], isRunning: true }));
    });
    await settle();
    expect(output()[0]).toBe("m1");
    act(() => {
      useConversationStore.setState({ isRunning: false });
      useFocusStore.setState({ focused: "agent-input" });
    });
    await settle();
    await say("m6");
    await waitFor(() => !isRunning() && output().at(-1) === "You said **m6**.");
  });

  describe("a long answer", () => {
    const LONG = ["Beginning", ...Array.from({ length: 60 }, (_, i) => `line ${i}`), "The end"].join("\n");
    const start = async () => {
      await say("wait");
      await waitFor(() => output().includes("Once upon"));
    };
    const finish = async (...after: OutputItem[]) => {
      act(() => {
        const answer: OutputItem = { kind: "text", id: "long", text: LONG, isDone: true };
        useConversationStore.setState(({ items }) => ({ items: [...items, TOOL, answer, ...after] }));
      });
      await settle(150);
      act(() => useConversationStore.setState({ isRunning: false, isFinished: true }));
      await settle(200);
    };
    const showTab = async (activeTab: "agent" | "files") => {
      act(() => useNavigationStore.setState({ activeTab, lastTab: activeTab }));
      await settle(200);
    };
    const TOOL: OutputItem = { kind: "tool", id: "t", name: "read", detail: "a.txt", status: "done", error: "" };

    it("is shown from its beginning once it is done, and the next message at the end again", async () => {
      await start();
      await finish();
      expect(output()[0]).toBe("Beginning");
      act(() => useFocusStore.setState({ focused: "agent-input" }));
      await say("next");
      await waitFor(() => !isRunning() && output().at(-1) === "You said **next**.");
    });

    it("is shown from its beginning when coming back from another tab, but only once", async () => {
      await start();
      await showTab("files");
      await finish();
      await showTab("agent");
      expect(output()[0]).toBe("Beginning");
      for (let i = 0; i < 5; i++) await setup.mockMouse.scroll(80, 10, "down");
      await settle();
      const read = output()[0];
      expect(read).not.toBe("Beginning");
      await showTab("files");
      await showTab("agent");
      expect(output()[0]).toBe(read);
    });

    it("stays at the end if the agent says nothing after its last tool", async () => {
      await start();
      await finish({ ...TOOL, id: "last", detail: "last.txt" });
      expect(output().at(-1)).toContain("last.txt");
    });

    it("does not pull back someone who scrolls up right when it is done", async () => {
      await start();
      act(() => {
        const answer: OutputItem = { kind: "text", id: "long", text: LONG, isDone: true };
        useConversationStore.setState(({ items }) => ({ items: [...items, TOOL, answer] }));
      });
      await settle(150);
      act(() => useConversationStore.setState({ isRunning: false, isFinished: true }));
      // More than the two rows that "Working…" leaves behind.
      for (let i = 0; i < 6; i++) await setup.mockMouse.scroll(80, 10, "up");
      await settle(200);
      expect(output()[0]).not.toBe("Beginning");
      expect(output().at(-1)).not.toBe("The end");
    });

    it("does not move the output of someone who has scrolled up", async () => {
      await start();
      act(() => {
        const text: OutputItem = { kind: "text", id: "before", text: LONG, isDone: true };
        useConversationStore.setState(({ items }) => ({ items: [...items, text] }));
      });
      await settle(150);
      for (let i = 0; i < 60; i++) await setup.mockMouse.scroll(80, 10, "up");
      await settle();
      expect(output()[0]).toBe("wait");
      await finish();
      expect(output()[0]).toBe("wait");
    });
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
