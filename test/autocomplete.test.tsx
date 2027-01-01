/** Suggestions in the whole app, with the real language server. */
import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { createRoot } from "@opentui/react";
import { createTestRenderer, type TestRendererSetup } from "@opentui/core/testing";
import { CodeTreeView } from "../src/app/CodeTreeView";
import { useFocusStore } from "../src/app/focus-store";
import { useEditorStore } from "../src/editor/editor-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { stopLanguageServer } from "../src/language/shared-server";
import { createTempProject } from "./utils/temp-project";

describe("Suggestions in the app", () => {
  const project = createTempProject();
  const files = {
    "main.ts": "const list = [1];\n\n",
    "greet.ts": "export function greetPerson(name: string) { return name; }\n",
    "Page.vue": '<script setup lang="ts">\nconst total = 1;\n</script>\n<template>{{ }}</template>\n',
    "a.py": "def load_users():\n    pass\n\n",
    "b.py": "class LoadBalancer: pass\n",
    // Without it, the server only knows the files that are open.
    "tsconfig.json": "{}",
    "notes.md": "wonderful words\n\n",
  };
  const at = (name: string) => path.join(project, name);
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(at(name), text);

  const settle = async (ms = 120) => {
    await Bun.sleep(ms);
    await setup.flush();
  };
  const state = () => useEditorStore.getState();
  const content = () => state().tabs.find((tab) => tab.path === state().activePath)?.content;
  const frame = () => setup.captureCharFrame();
  const type = async (text: string) => {
    await setup.mockInput.typeText(text);
    await settle();
  };
  const keys = async (bytes: string) => {
    setup.renderer.stdin.emit("data", Buffer.from(bytes));
    await settle();
  };
  /** Opens a file with the caret at a position. */
  const openAt = async (name: string, line: number, character: number) => {
    act(() => state().openAt(at(name), { line, character }));
    act(() => useFocusStore.setState({ focused: "editor" }));
    await settle();
  };
  const waitFor = async (text: string) => {
    for (let i = 0; i < 60 && !frame().includes(text); i++) await settle(100);
    expect(frame()).toContain(text);
  };

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    state().closeAll();
    useTreeStore.getState().openFolder(project);
    setup = await createTestRenderer({ width: 110, height: 30, kittyKeyboard: true });
    root = createRoot(setup.renderer);
    act(() => root.render(<CodeTreeView />));
  });
  afterEach(() => {
    act(() => root.unmount());
    setup.renderer.destroy();
  });
  afterAll(() => {
    stopLanguageServer();
    state().closeAll();
    useTreeStore.getState().openFolder(process.cwd());
  });

  it("suggests members behind a dot and inserts the chosen one", async () => {
    await openAt("main.ts", 1, 0);
    await type("list.");
    await waitFor("copyWithin");
    await type("filt");
    await waitFor("filter");
    await keys("\t");
    expect(content()).toBe("const list = [1];\nlist.filter\n");
    expect(frame()).not.toContain("method");
    await type("(");
    expect(content()).toBe("const list = [1];\nlist.filter(\n");
  });

  it("adds the import with the name, as one step of undo", async () => {
    await openAt("main.ts", 1, 0);
    await type("gree");
    await waitFor("./greet");
    await keys("\r");
    expect(content()).toBe('import { greetPerson } from "./greet";\n\nconst list = [1];\ngreetPerson\n');
    await type("()");
    expect(content()).toContain("\ngreetPerson()\n");
    act(() => state().stepHistory("undo"));
    await settle();
    act(() => state().stepHistory("undo"));
    await settle();
    expect(content()).toBe("const list = [1];\ngree\n");
  });

  it("works in the template of a component", async () => {
    await openAt("Page.vue", 3, 13);
    await type("gree");
    await waitFor("./greet");
    await keys("\r");
    expect(content()).toBe(
      '<script setup lang="ts">\nimport { greetPerson } from "./greet";\nconst total = 1;\n</script>\n<template>{{ greetPerson}}</template>\n',
    );
  });

  it("suggests the words of files in the same language without a server", async () => {
    await openAt("b.py", 1, 0);
    await openAt("a.py", 2, 0);
    act(() => state().keep(at("b.py")));
    await type("loa");
    await waitFor("load_users");
  });

  it("stays quiet in Markdown until Ctrl+Space", async () => {
    await openAt("notes.md", 1, 0);
    await type("won");
    await settle(300);
    expect(frame().match(/wonderful/g)).toHaveLength(1);
    await keys("\x1b[32;5u");
    await waitFor("╭");
    expect(frame().match(/wonderful/g)).toHaveLength(2);
    await keys("\x1b[27u");
    expect(frame().match(/wonderful/g)).toHaveLength(1);
  });
});
