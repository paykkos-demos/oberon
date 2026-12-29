import { afterEach, describe, expect, it } from "bun:test";
import { findWindow, isOpenedByFinder, newShellTty, tallerWindow } from "../src/app/finder-window";
import { fakeCommands } from "./utils/fake-commands";

describe("Window opened by Finder", () => {
  let fake: ReturnType<typeof fakeCommands> | undefined;

  afterEach(() => {
    fake?.restore();
    fake = undefined;
  });

  it("is never assumed when running from source", () => {
    expect(isOpenedByFinder()).toBe(false);
  });

  it("only makes the window taller, and keeps its width", () => {
    expect(tallerWindow(120, 30)).toBe("\x1b[8;45;120t");
    expect(tallerWindow(120, 45)).toBe("");
    expect(tallerWindow(120, 60)).toBe("");
  });

  it.each([
    ["  00:01 ttys003 ", "ttys003"],
    ["  00:42 ttys003 ", undefined],
    ["03:00:01 ttys003", undefined],
    ["  00:01 ??", undefined],
  ])("recognizes a shell that has just started: %p", (line, tty) => {
    fake = fakeCommands(["ps"], `echo '${line}'`);
    expect(newShellTty(1)).toBe(tty);
  });

  it("finds a window id, or nothing", async () => {
    fake = fakeCommands(["osascript"], "echo 763");
    expect(await findWindow("ttys003")).toBe("763");
    fake.restore();
    fake = fakeCommands(["osascript"], "exit 1");
    expect(await findWindow("ttys003")).toBeUndefined();
  });
});
