import { existsSync, mkdirSync } from "node:fs";
import { basename, join } from "node:path";
import { $ } from "bun";
import { downloadChecked } from "./checked-download";
import { builtFolder, RUST, type vmPlatforms, WORK_FOLDER } from "./patched-wezterm";

export type VmPlatform = (typeof vmPlatforms)[number];

const LIMA = "2.3.2";
const LIMA_RELEASE = `https://github.com/lima-vm/lima/releases/download/v${LIMA}`;
const UBUNTU = "https://cloud-images.ubuntu.com/releases/jammy/release-20261213";
const NAME = "oberon";

const limactl = join(WORK_FOLDER, "lima-tool/bin/limactl");
const env = { ...process.env, LIMA_HOME: join(WORK_FOLDER, "lima") };
const terminalFolder = join(import.meta.dir, "../terminal");

async function installLima(): Promise<void> {
  if (existsSync(limactl)) return;
  const archive = `lima-${LIMA}-Darwin-arm64.tar.gz`;
  const file = join(WORK_FOLDER, "dl", archive);
  await downloadChecked(`${LIMA_RELEASE}/${archive}`, file, `${LIMA_RELEASE}/SHA256SUMS`);
  mkdirSync(join(WORK_FOLDER, "lima-tool"), { recursive: true });
  await $`tar xzf ${file} -C ${join(WORK_FOLDER, "lima-tool")}`;
}

async function startMachine(): Promise<void> {
  if (existsSync(join(env.LIMA_HOME, NAME))) {
    await $`${limactl} start --tty=false ${NAME}`.env(env).quiet();
    return;
  }
  const image = join(WORK_FOLDER, "vm/ubuntu.img");
  if (!existsSync(image)) {
    await downloadChecked(`${UBUNTU}/ubuntu-22.04-server-cloudimg-arm64.img`, image, `${UBUNTU}/SHA256SUMS`);
  }
  console.log("Creating the virtual machine");
  const settings = join(terminalFolder, "linux-vm.yaml");
  await $`${limactl} start --tty=false --timeout 30m --name ${NAME} ${settings}`.env(env).quiet();
}

/** Builds in a virtual machine with Ubuntu, which has the libraries of Linux and a compiler for Windows. */
export async function buildInVm(platforms: VmPlatform[]): Promise<void> {
  if (process.arch !== "arm64") throw new Error("The virtual machine needs a Mac with Apple silicon.");
  const [first] = platforms;
  if (!first) return;
  // The same folder for all platforms of the virtual machine.
  const built = builtFolder(first);
  mkdirSync(built, { recursive: true });
  await installLima();
  await startMachine();
  const script = Bun.file(join(terminalFolder, "build-in-vm.sh"));
  const output = `/built/${basename(built)}`;
  try {
    await $`${limactl} shell --workdir / ${NAME} -- bash -s -- ${RUST} ${output} ${platforms} < ${script}`.env(env);
  } finally {
    await $`${limactl} stop ${NAME}`.env(env).quiet();
  }
}
