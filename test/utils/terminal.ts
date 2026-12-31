import { spyOn } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Tests must not depend on the terminal they are started in.
delete process.env.TERM_PROGRAM;
delete process.env.LC_TERMINAL;

// Tests must not read or change the user's own `.oberon` folder.
const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "oberon-home-")));
spyOn(os, "homedir").mockReturnValue(home);
process.on("exit", () => fs.rmSync(home, { recursive: true, force: true }));
