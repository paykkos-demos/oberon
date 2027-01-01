import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const patchFile = (name: string) => join(import.meta.dir, "../terminal", name);
export const POINTER_PATCH = patchFile("mouse-pointer.patch");
export const UNSAVED_PATCH = patchFile("unsaved-files.patch");
export const MAC_PATCH = patchFile("mac-menu.patch");

const SHARED_PATCHES = [POINTER_PATCH, UNSAVED_PATCH];
/** In the order in which they are applied. */
export const PATCHES = [...SHARED_PATCHES, MAC_PATCH];

/** Compilers, WezTerm's source and the finished programs. Too big for the project's own folder. */
export const WORK_FOLDER = join(homedir(), ".cache/oberon-wezterm");
export const SOURCE = join(WORK_FOLDER, "src");

/** From the time of the WezTerm release. Newer versions do not compile all of its libraries. */
export const RUST = "1.75.0";

export const macPlatforms = ["macos-arm64"] as const;
export const vmPlatforms = ["linux-arm64", "linux-x64", "windows"] as const;
export type WezTermPackage = (typeof macPlatforms)[number] | (typeof vmPlatforms)[number];

/**
 * The folder for programs with the current patches. A changed patch needs new builds. The patch for the
 * menus of macOS changes nothing elsewhere, so the other platforms do not need new builds for it.
 */
export function builtFolder(name: WezTermPackage): string {
  const isMac = (macPlatforms as readonly string[]).includes(name);
  const hasher = new Bun.CryptoHasher("sha256");
  for (const patch of isMac ? PATCHES : SHARED_PATCHES) hasher.update(readFileSync(patch));
  return join(WORK_FOLDER, "built", hasher.digest("hex").slice(0, 12));
}

export function patchedProgram(name: WezTermPackage): string {
  return join(builtFolder(name), name, "wezterm-gui");
}

/** WezTerm with Oberon's patches, or undefined when it was not built for this platform. */
export async function readPatchedProgram(name: WezTermPackage): Promise<Uint8Array | undefined> {
  const program = patchedProgram(name);
  if (existsSync(program)) return Bun.file(program).bytes();
  const menus = name.startsWith("macos") ? " The menu bar shows the menus of the terminal." : "";
  console.warn(
    `The terminal of the ${name} app is not patched, so the mouse pointer stays an arrow, ` +
      `and closing the window does not ask about unsaved files.${menus} ` +
      `Run "bun run build:terminal ${name}" first.`,
  );
  return undefined;
}
