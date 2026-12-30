import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const PATCH = join(import.meta.dir, "../terminal/mouse-pointer.patch");

/** Compilers, WezTerm's source and the finished programs. Too big for the project's own folder. */
export const WORK_FOLDER = join(homedir(), ".cache/oberon-wezterm");
export const SOURCE = join(WORK_FOLDER, "src");

/** From the time of the WezTerm release. Newer versions do not compile all of its libraries. */
export const RUST = "1.75.0";

export const macPlatforms = ["macos-arm64", "macos-x64"] as const;
export const vmPlatforms = ["linux-arm64", "linux-x64", "windows"] as const;
export type WezTermPackage = (typeof macPlatforms)[number] | (typeof vmPlatforms)[number];

/** The folder for programs with the current patch. A changed patch needs new builds. */
export function builtFolder(): string {
  const patch = new Bun.CryptoHasher("sha256").update(readFileSync(PATCH)).digest("hex").slice(0, 12);
  return join(WORK_FOLDER, "built", patch);
}

export function patchedProgram(name: WezTermPackage): string {
  return join(builtFolder(), name, "wezterm-gui");
}

/** WezTerm with Oberon's patch, or undefined when it was not built for this platform. */
export async function readPatchedProgram(name: WezTermPackage): Promise<Uint8Array | undefined> {
  const program = patchedProgram(name);
  if (existsSync(program)) return Bun.file(program).bytes();
  console.warn(
    `The mouse pointer stays an arrow in the ${name} app, because its terminal is not patched. ` +
      `Run "bun run build:terminal ${name}" first.`,
  );
  return undefined;
}
