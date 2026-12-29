import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { parseColor, VideoRenderable, type Renderable } from "@opentui/core";
import { createTestRenderer, type TestRendererSetup } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { welcomeVideo } from "../src/shared/asset-paths";
import { palette } from "../src/shared/theme";
import { WelcomeView } from "../src/welcome/WelcomeView";

function findVideo(node: Renderable): VideoRenderable | undefined {
  if (node instanceof VideoRenderable) return node;
  for (const child of node.getChildren()) {
    const found = findVideo(child);
    if (found) return found;
  }
  return undefined;
}

describe("Welcome video", () => {
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;
  let video: VideoRenderable;

  const until = async (condition: () => boolean) => {
    for (let i = 0; i < 100 && !condition(); i++) await Bun.sleep(20);
    expect(condition()).toBe(true);
  };

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    setup = await createTestRenderer({ width: 90, height: 40 });
    root = createRoot(setup.renderer);
    act(() => root.render(<WelcomeView onContinue={() => {}} />));
    setup.renderer.start();
    video = findVideo(setup.renderer.root)!;
    await until(() => video.playing && video.currentTime > 0);
  });

  afterEach(() => {
    act(() => root.unmount());
    setup.renderer.destroy();
  });

  it("starts over at the end, without opening an audio device", async () => {
    expect(video.audio).toBe(false);
    video.seek(video.duration - 0.2);
    await until(() => video.currentTime > video.duration - 1);
    await until(() => video.currentTime < 1);
    expect(video.playing).toBe(true);
  });

  it("blends into the background", async () => {
    await Bun.sleep(200);
    const background = parseColor(palette.background).toInts();
    const line = setup.captureSpans().lines[video.y];
    let x = 0;
    const corner = line.spans.find((span) => (x += span.width) > video.x)!;
    corner.bg.toInts().slice(0, 3).forEach((value, i) => {
      expect(Math.abs(value - background[i])).toBeLessThanOrEqual(3);
    });
  });
});

describe("copyToDisk", () => {
  it("makes one copy, and deletes it when the process ends", async () => {
    const script = `
      import { copyToDisk } from ${JSON.stringify(path.join(import.meta.dir, "../src/shared/file-on-disk.ts"))};
      const first = copyToDisk(${JSON.stringify(welcomeVideo)});
      const same = first === copyToDisk(${JSON.stringify(welcomeVideo)});
      const { size } = await Bun.file(first).stat();
      console.log(JSON.stringify({ first, same, size }));
    `;
    const child = Bun.spawn(["bun", "-e", script], { stdout: "pipe" });
    const { first, same, size } = JSON.parse(await new Response(child.stdout).text()) as {
      first: string;
      same: boolean;
      size: number;
    };
    expect(await child.exited).toBe(0);
    expect(same).toBe(true);
    expect(size).toBe(fs.statSync(welcomeVideo).size);
    expect(fs.existsSync(path.dirname(first))).toBe(false);
  });
});
