import { afterEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { systemTrash } from "../src/file-tree/trash";
import { fakeCommands } from "./utils/fake-commands";

const COMMANDS = ["osascript", "powershell.exe", "gio"];

let commands: ReturnType<typeof fakeCommands>;
afterEach(() => commands.restore());

describe("the trash of the system", () => {
  it("passes the paths as JSON in ASCII on macOS and Windows", async () => {
    for (const platform of ["darwin", "win32"] as const) {
      commands = fakeCommands(COMMANDS, 'cat > "$(dirname "$0")/input"');
      const paths = ["/a/ö \"b\".txt", "/a/$(x)\n-c"];
      expect(await systemTrash(paths, platform)).toBeNull();
      const input = fs.readFileSync(path.join(commands.folder, "input"), "utf8");
      expect(input).toMatch(/^[ -~]+$/);
      expect(JSON.parse(input)).toEqual(paths);
      commands.restore();
    }
  });

  it("passes the paths as arguments on Linux, in several calls", async () => {
    commands = fakeCommands(COMMANDS, 'echo "$#" >> "$(dirname "$0")/calls"');
    expect(await systemTrash(Array.from({ length: 250 }, (_, i) => `/a/${i}`), "linux")).toBeNull();
    expect(fs.readFileSync(path.join(commands.folder, "calls"), "utf8")).toBe("102\n102\n52\n");
  });

  it("returns the first error, or that the command failed", async () => {
    commands = fakeCommands(COMMANDS, 'echo "No space."; echo "Second."');
    expect(await systemTrash(["/a"], "darwin")).toBe("No space.");
    commands.restore();
    commands = fakeCommands(COMMANDS, "exit 3");
    expect(await systemTrash(["/a"], "linux")).toBe("gio failed.");
  });

  it("says what is missing", async () => {
    commands = fakeCommands([], "");
    const original = process.env.PATH;
    process.env.PATH = commands.folder;
    try {
      expect(await systemTrash(["/a"], "linux")).toContain("Install gio");
    } finally {
      process.env.PATH = original;
    }
  });
});
