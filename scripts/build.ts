import { chmodSync, cpSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { $, type BunPlugin } from "bun";
import { layoutFor, type Layout } from "./layout";
import { finishMacApp } from "./mac-app";
import { targets, type Target } from "./targets";
import { unusedBunFeatures, withoutTreeSitter } from "./unused-parts";
import { wezTermFiles } from "./wezterm";
import { brandWindowsProgram } from "./windows-app";

const ROOT = join(import.meta.dir, "..");
const DIST = join(ROOT, "dist");
const MODULES = join(ROOT, "node_modules");
const LICENSE_FILE = /^(LICENSE|NOTICE|PATENTS|AUTHORS|FFMPEG-SOURCE)/;

function chosenTargets(names: string[]): Target[] {
  const unknown = names.filter((name) => !targets.some((target) => target.name === name));
  if (unknown.length > 0) {
    const known = targets.map((target) => target.name).join(", ");
    console.error(`Unknown target: ${unknown.join(", ")}. Choose from: ${known}`);
    process.exit(1);
  }
  return names.length === 0 ? targets : targets.filter((target) => names.includes(target.name));
}

function onlyTargetLibraries(target: Target): BunPlugin {
  return {
    name: "only-target-libraries",
    setup(build) {
      build.onLoad({ filter: /@resvg[\\/]resvg-js[\\/]js-binding\.js$/ }, () => ({
        contents: `module.exports = require("@resvg/resvg-js-${target.resvg}");`,
        loader: "js",
      }));
      if (target.libc !== "musl") return;
      build.onLoad({ filter: /@opentui[\\/]core-linux-(x64|arm64)[\\/]index\.bun\.js$/ }, () => ({
        contents: 'export default "";',
        loader: "js",
      }));
    },
  };
}

function copyLicenses(target: Target, licenses: string): void {
  const packages = {
    opentui: `@opentui/core-${target.opentui}`,
    "seti-ui": "seti-ui",
    typescript: `@typescript/typescript-${target.typescript}`,
  };
  for (const [name, packageName] of Object.entries(packages)) {
    const source = join(MODULES, packageName);
    for (const file of readdirSync(source).filter((each) => LICENSE_FILE.test(each))) {
      cpSync(join(source, file), join(licenses, name, file));
    }
  }
  if (target.wezterm) cpSync(join(ROOT, "assets/licenses"), join(licenses, "wezterm"), { recursive: true });
}

async function addWezTerm(target: Target, layout: Layout): Promise<void> {
  if (!target.wezterm) return;
  for (const [name, bytes] of await wezTermFiles(target.wezterm)) {
    const isWindowsProgram = name === "wezterm-gui.exe";
    const file = join(layout.terminal, isWindowsProgram ? "Oberon.exe" : name);
    await Bun.write(file, isWindowsProgram ? brandWindowsProgram(bytes) : bytes);
    chmodSync(file, 0o755);
  }
  cpSync(join(ROOT, "assets/wezterm.lua"), layout.settings);
}

function addTypeScript(target: Target, layout: Layout): void {
  cpSync(join(MODULES, `@typescript/typescript-${target.typescript}/lib`), layout.typescript, { recursive: true });
}

async function buildTarget(target: Target): Promise<void> {
  const folder = join(DIST, target.name);
  rmSync(folder, { recursive: true, force: true });
  const layout = layoutFor(target, folder);
  mkdirSync(dirname(layout.program), { recursive: true });
  mkdirSync(dirname(layout.settings), { recursive: true });

  await Bun.build({
    entrypoints: [join(ROOT, "src/index.tsx")],
    minify: true,
    define: {
      "process.env.NODE_ENV": '"production"',
      "process.env.DEV": '"false"',
      ...(target.libc && { "process.env.OPENTUI_LIBC": JSON.stringify(target.libc) }),
    },
    plugins: [onlyTargetLibraries(target), withoutTreeSitter],
    compile: {
      target: target.bun,
      outfile: layout.program,
      assets: [
        join(ROOT, "assets/welcome/stars.png"),
        join(ROOT, "assets/welcome/uranus.png"),
        join(ROOT, "assets/icon/moon.png"),
        join(MODULES, "seti-ui/icons"),
      ],
      autoloadDotenv: false,
      autoloadBunfig: false,
      trim: { remove: unusedBunFeatures },
    },
  });
  copyLicenses(target, layout.licenses);
  addTypeScript(target, layout);
  await addWezTerm(target, layout);
  if (layout.macApp) await finishMacApp(layout.macApp);
}

const chosen = chosenTargets(Bun.argv.slice(2));
const platforms = ["--os=darwin", "--os=linux", "--os=win32", "--cpu=x64", "--cpu=arm64"];
await $`bun install --frozen-lockfile ${platforms}`.cwd(ROOT).quiet();
for (const target of chosen) {
  await buildTarget(target);
  console.log(`dist/${target.name}`);
}
