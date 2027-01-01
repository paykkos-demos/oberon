import { existsSync, mkdirSync } from "node:fs";
import { $ } from "bun";
import { macPlatforms, PATCHES, patchedProgram, SOURCE, vmPlatforms, WORK_FOLDER } from "./patched-wezterm";
import { buildOnMac } from "./terminal-mac";
import { buildInVm } from "./terminal-vm";
import { VERSION } from "./wezterm";

async function patchSource(): Promise<void> {
  if (!existsSync(SOURCE)) {
    await $`git clone --depth 1 --branch ${VERSION} https://github.com/wezterm/wezterm.git ${SOURCE}`;
    await $`git submodule update --init --recursive --depth 1`.cwd(SOURCE);
  }
  await $`git reset -q --hard ${VERSION}`.cwd(SOURCE);
  await $`git clean -qfd`.cwd(SOURCE);
  for (const patch of PATCHES) await $`git apply ${patch}`.cwd(SOURCE);
}

const names = Bun.argv.slice(2);
const known: string[] = [...macPlatforms, ...vmPlatforms];
const unknown = names.filter((name) => !known.includes(name));
if (unknown.length > 0) {
  console.error(`Unknown platform: ${unknown.join(", ")}. Choose from: ${known.join(", ")}`);
  process.exit(1);
}
if (process.platform !== "darwin") {
  console.error("Only a Mac can build the terminal.");
  process.exit(1);
}

const isMissing = (name: (typeof macPlatforms | typeof vmPlatforms)[number]) =>
  (names.length === 0 || names.includes(name)) && !existsSync(patchedProgram(name));
const onMac = macPlatforms.filter(isMissing);
const inVm = vmPlatforms.filter(isMissing);

if (onMac.length + inVm.length > 0) {
  mkdirSync(WORK_FOLDER, { recursive: true });
  await patchSource();
  if (onMac.length > 0) await buildOnMac(onMac);
  if (inVm.length > 0) await buildInVm(inVm);
}
console.log("The terminal is ready. Now run: bun run build");
