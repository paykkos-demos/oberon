import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import path from "node:path";
import { act } from "react";
import { createRoot } from "@opentui/react";
import type { TestRendererSetup } from "@opentui/core/testing";
import { useUnsavedSignal } from "../src/app/use-unsaved-signal";
import { useEditorStore } from "../src/editor/editor-store";
import { createAppRenderer } from "./utils/app-renderer";
import { createTempProject } from "./utils/temp-project";

function Signal() {
  useUnsavedSignal();
  return <text>app</text>;
}

const START = { row: 0, col: 0 };
const UNSAVED = "\x1b]1337;SetUserVar=oberon_unsaved=MQ==\x07";
const SAVED = "\x1b]1337;SetUserVar=oberon_unsaved=MA==\x07";

describe("telling the terminal about unsaved files", () => {
  const file = path.join(createTempProject(), "README.md");
  const platform = process.platform;
  const terminal = process.env.TERM_PROGRAM;
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;
  let written: string[];
  let restoreOutput: () => void;

  const use = (name: string, program: string) => {
    Object.defineProperty(process, "platform", { value: name });
    process.env.TERM_PROGRAM = program;
  };
  const show = async () => {
    setup = await createAppRenderer({ width: 20, height: 5 });
    root = createRoot(setup.renderer);
    act(() => root.render(<Signal />));
    await settle();
  };
  const settle = async () => {
    await setup.flush();
    await Bun.sleep(60);
  };
  const edit = async (content: string) => {
    act(() => useEditorStore.getState().setContent(file, content, { before: START, after: START, index: 0 }));
    await settle();
  };
  const signals = () => written.filter((text) => text.includes("oberon_unsaved"));

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    useEditorStore.getState().closeAll();
    useEditorStore.getState().open(file);
    written = [];
    const output = spyOn(process.stdout, "write").mockImplementation((text) => {
      written.push(String(text));
      return true;
    });
    restoreOutput = () => output.mockRestore();
  });
  afterEach(() => {
    restoreOutput();
    act(() => root.unmount());
    setup.renderer.destroy();
    useEditorStore.getState().closeAll();
    Object.defineProperty(process, "platform", { value: platform });
    if (terminal === undefined) delete process.env.TERM_PROGRAM;
    else process.env.TERM_PROGRAM = terminal;
  });

  it("says when the first change is made and when the last one is gone", async () => {
    use("darwin", "WezTerm");
    await show();
    expect(signals()).toEqual([]);
    const saved = useEditorStore.getState().tabs[0].content;
    await edit("a");
    await edit("ab");
    expect(signals()).toEqual([UNSAVED]);
    await edit(saved);
    expect(signals()).toEqual([UNSAVED, SAVED]);
  });

  it("says nothing to other terminals", async () => {
    use("darwin", "iTerm.app");
    await show();
    await edit("a");
    expect(signals()).toEqual([]);
  });
});
