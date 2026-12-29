import { afterEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { openUrl } from "../src/app/open-url";
import { pickFolder } from "../src/menus/folder-picker";
import { fakeCommands } from "./utils/fake-commands";

const PICKERS = ["osascript", "zenity"];
const OPENERS = ["open", "xdg-open"];

let commands: ReturnType<typeof fakeCommands>;
afterEach(() => commands.restore());

describe("pickFolder", () => {
  it("returns the chosen folder without the line break", async () => {
    commands = fakeCommands(PICKERS, 'echo "/tmp/my folder"');
    expect(await pickFolder()).toBe("/tmp/my folder");
  });

  it("returns null when the dialog is cancelled", async () => {
    commands = fakeCommands(PICKERS, 'echo "/tmp/ignored"; exit 1');
    expect(await pickFolder()).toBeNull();
  });

  it("returns null when the dialog answers nothing", async () => {
    commands = fakeCommands(PICKERS, "exit 0");
    expect(await pickFolder()).toBeNull();
  });
});

describe("openUrl", () => {
  it("passes the address on as one argument, without a shell", async () => {
    commands = fakeCommands(OPENERS, 'printf "%s\\n" "$#" "$1" > "$(dirname "$0")/call.tmp"; mv "$(dirname "$0")/call.tmp" "$(dirname "$0")/call"');
    const url = "https://a.b/?q=$(touch x)&r=`id`;ls";
    openUrl(url);
    const call = path.join(commands.folder, "call");
    for (let i = 0; i < 100 && !fs.existsSync(call); i++) await Bun.sleep(20);
    expect(fs.readFileSync(call, "utf8")).toBe(`1\n${url}\n`);
  });
});
