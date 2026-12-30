import { chmodSync, cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { $ } from "bun";
import { downloadChecked } from "./checked-download";
import { macPlatforms, patchedProgram, RUST, SOURCE, WORK_FOLDER } from "./patched-wezterm";

export type MacPlatform = (typeof macPlatforms)[number];

const triples: Record<MacPlatform, string> = {
  "macos-arm64": "aarch64-apple-darwin",
  "macos-x64": "x86_64-apple-darwin",
};
const CARGO = join(WORK_FOLDER, "cargo/bin/cargo");
const RUSTUP = join(WORK_FOLDER, "cargo/bin/rustup");
const env = {
  ...process.env,
  RUSTUP_HOME: join(WORK_FOLDER, "rustup"),
  CARGO_HOME: join(WORK_FOLDER, "cargo"),
  MACOSX_DEPLOYMENT_TARGET: "10.12",
};

async function installRust(): Promise<void> {
  if (existsSync(RUSTUP)) return;
  const url = `https://static.rust-lang.org/rustup/dist/${triples[`macos-${process.arch as "arm64" | "x64"}`]}/rustup-init`;
  const installer = join(WORK_FOLDER, "dl/rustup-init");
  await downloadChecked(url, installer, `${url}.sha256`);
  chmodSync(installer, 0o755);
  await $`${installer} -y --no-modify-path --profile minimal --default-toolchain ${RUST}`.env(env);
}

export async function buildOnMac(platforms: MacPlatform[]): Promise<void> {
  await installRust();
  const chosen = platforms.map((platform) => triples[platform]);
  await $`${RUSTUP} target add --toolchain ${RUST} ${chosen}`.env(env).quiet();
  const targets = chosen.flatMap((triple) => ["--target", triple]);
  await $`${CARGO} +${RUST} build --locked --release -p wezterm-gui ${targets}`.cwd(SOURCE).env(env);
  for (const platform of platforms) {
    const program = patchedProgram(platform);
    mkdirSync(dirname(program), { recursive: true });
    cpSync(join(SOURCE, "target", triples[platform], "release/wezterm-gui"), program);
  }
}
