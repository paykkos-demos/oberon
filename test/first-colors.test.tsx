/** Files are never drawn without their colors, not even for a moment. */
import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { rgbToHex } from "@opentui/core";
import type { TestRendererSetup } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { CodeTreeView } from "../src/app/CodeTreeView";
import { useEditorStore } from "../src/editor/editor-store";
import { useTreeStore } from "../src/file-tree/tree-store";
import { syntaxStyles } from "../src/highlighting/syntax-styles";
import { createAppRenderer } from "./utils/app-renderer";
import { createTempProject } from "./utils/temp-project";

describe("The first colors of a file", () => {
  const project = createTempProject();
  const files = ["first.ts", "second.ts", "third.py"].map((name) => path.join(project, name));
  // In another line each, because the highlights of the last file stay until the next ones are painted.
  files.forEach((file, index) => fs.writeFileSync(file, `${"\n".repeat(index)}"text${index}"\n${"x = 1\n".repeat(index === 1 ? 5000 : 5)}`));
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;
  /** The colors of the string in each frame that shows it. */
  let colors: Record<string, string[]>;

  /** Draws often, because a test renderer only draws when it is asked to. */
  const settle = async (ms: number) => {
    for (let passed = 0; passed < ms; passed += 10) {
      await setup.flush();
      await Bun.sleep(10);
    }
  };
  const record = () => {
    for (const { spans } of setup.captureSpans().lines) {
      const match = /"(text\d)"/.exec(spans.map(({ text }) => text).join(""));
      if (!match) continue;
      let start = 0;
      for (const { text, fg } of spans) {
        const isInString = start < match.index + match[0].length && start + text.length > match.index;
        if (isInString) (colors[match[1]] ??= []).push(rgbToHex(fg).toLowerCase());
        start += text.length;
      }
    }
  };

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = false;
    colors = {};
    useEditorStore.getState().closeAll();
    useTreeStore.getState().openFolder(project);
    setup = await createAppRenderer({ width: 100, height: 30 });
    setup.renderer.on("frame", record);
    root = createRoot(setup.renderer);
    root.render(<CodeTreeView />);
    await settle(200);
  });
  afterEach(() => {
    act(() => root.unmount());
    setup.renderer.destroy();
  });
  afterAll(() => {
    useEditorStore.getState().closeAll();
    useTreeStore.getState().openFolder(process.cwd());
  });

  it("are there in the first frame, for the first file and for others", async () => {
    for (const file of [...files, files[0]]) {
      useEditorStore.getState().open(file);
      await settle(300);
    }
    for (const name of ["text0", "text1", "text2"]) {
      expect(colors[name].length).toBeGreaterThan(0);
      expect(new Set(colors[name])).toEqual(new Set([syntaxStyles.string.fg as string]));
    }
  });
});
