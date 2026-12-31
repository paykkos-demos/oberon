import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { createRoot } from "@opentui/react";
import type { TestRendererSetup } from "@opentui/core/testing";
import { NO_CONVERSATION, useConversationStore } from "../src/agent/conversation-store";
import { DEFAULT_INPUT_HEIGHT, useInputHeightStore } from "../src/agent/input-height-store";
import { App } from "../src/app/App";
import { useNavigationWidthStore } from "../src/app/navigation-width-store";
import { useViewStore } from "../src/app/view-store";
import { useEditorStore } from "../src/editor/editor-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { useNavigationStore } from "../src/navigation/navigation-store";
import { DEFAULT_NAVIGATION_WIDTH } from "../src/shared/layout";
import { createAppRenderer } from "./utils/app-renderer";
import { createTempProject } from "./utils/temp-project";

const LONG_TEXT = Array.from({ length: 200 }, (_, i) => `line ${i}`).join("\n\n");

describe("height of the panels", () => {
  const project = createTempProject();
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  const settle = async () => {
    for (let i = 0; i < 4; i++) {
      await Bun.sleep(20);
      await setup.flush();
    }
  };
  /** Whether the frames of both sides end right above the status bar, which is the last row. */
  const expectFramesToEnd = async (panels = /^╰─+╯ ╰─+╯$/) => {
    await settle();
    const rows = setup.captureCharFrame().trimEnd().split("\n");
    expect(rows.at(-1)).not.toMatch(/[│╰╯█]\s*$/);
    expect(rows.at(-2)).toMatch(panels);
  };
  const resizePanels = async (check: () => Promise<void>) => {
    for (const navigationWidth of [30, 70, DEFAULT_NAVIGATION_WIDTH]) {
      act(() => useNavigationWidthStore.setState({ navigationWidth }));
      await check();
    }
  };

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    useTreeStore.getState().openFolder(project);
    useNavigationStore.setState({ activeTab: "files" });
    useViewStore.setState({ view: "code-tree" });
    setup = await createAppRenderer({ width: 118, height: 30 });
    root = createRoot(setup.renderer);
    act(() => root.render(<App onExit={() => {}} />));
    await settle();
  });
  afterEach(() => {
    act(() => {
      root.unmount();
      useEditorStore.getState().closeAll();
      useConversationStore.setState(NO_CONVERSATION);
      useInputHeightStore.setState({ inputHeight: DEFAULT_INPUT_HEIGHT });
      useNavigationWidthStore.setState({ navigationWidth: DEFAULT_NAVIGATION_WIDTH });
      useNavigationStore.setState({ activeTab: "files" });
    });
    setup.renderer.destroy();
  });
  afterAll(() => useTreeStore.getState().openFolder(process.cwd()));

  it("does not follow a long file, also when the width changes", async () => {
    const file = path.join(project, "long.txt");
    fs.writeFileSync(file, LONG_TEXT);
    act(() => useEditorStore.getState().open(file));
    await expectFramesToEnd();
    await resizePanels(expectFramesToEnd);
    act(() => useNavigationStore.setState({ activeTab: null }));
    await expectFramesToEnd();
  });

  it("does not follow a long answer or a tall input of the agent", async () => {
    act(() => {
      useNavigationStore.setState({ activeTab: "agent" });
      useConversationStore.setState({ items: [{ kind: "text", id: "1", text: LONG_TEXT, isDone: true }] });
    });
    await expectFramesToEnd();
    await resizePanels(expectFramesToEnd);
    act(() => useInputHeightStore.setState({ inputHeight: 60 }));
    await expectFramesToEnd();
  });

  it("keeps many tabs inside the frame of a low window", async () => {
    for (let i = 0; i < 20; i++) {
      const file = path.join(project, `tab-number-${i}.txt`);
      fs.writeFileSync(file, "text");
      act(() => useEditorStore.getState().open(file));
    }
    setup.resize(118, 12);
    // The icons of the navigation panel need a higher window.
    await expectFramesToEnd(/ ╰─+╯$/);
  });
});
