import os from "node:os";
import path from "node:path";

/** Oberon's own folder of the user: `~/.oberon`, and `.oberon` in the profile folder on Windows. It may not exist yet. */
export const dataFolder = () => path.join(os.homedir(), ".oberon");
