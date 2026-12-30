import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

const PROGRAM = process.platform === "win32" ? "tsc.exe" : "tsc";

export function findBundledServer(folder: string): string | undefined {
  return [join(folder, "typescript", PROGRAM), join(folder, "../Resources/typescript", PROGRAM)].find(existsSync);
}

function findInstalledServer(): string | undefined {
  try {
    const typescript = dirname(Bun.resolveSync("typescript/package.json", import.meta.dir));
    const native = `@typescript/typescript-${process.platform}-${process.arch}/package.json`;
    return join(dirname(Bun.resolveSync(native, typescript)), "lib", PROGRAM);
  } catch {
    return undefined;
  }
}

export function languageServerPath(): string | undefined {
  return Bun.isStandaloneExecutable ? findBundledServer(dirname(process.execPath)) : findInstalledServer();
}
