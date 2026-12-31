import fs from "node:fs";
import path from "node:path";
import { fakeCommands } from "./fake-commands";

/** Puts a stand-in for opencode first in the `PATH` until `restore` is called. */
export function fakeOpencode() {
  const server = path.join(import.meta.dir, "fake-opencode-server.ts");
  const { folder, restore } = fakeCommands(["opencode"], `exec "${process.execPath}" "${server}"`);
  const pidFile = path.join(folder, "pid");
  process.env.FAKE_OPENCODE_PID = pidFile;
  process.env.FAKE_OPENCODE = "";
  return {
    folder,
    pid: () => Number(fs.readFileSync(pidFile, "utf8")),
    /** The requests about sessions so far. */
    requests: () => fs.readFileSync(`${pidFile}.log`, "utf8").trim().split("\n"),
    restore: () => {
      restore();
      delete process.env.FAKE_OPENCODE;
      delete process.env.FAKE_OPENCODE_PID;
    },
  };
}
