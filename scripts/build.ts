import { cpSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { $, type BunPlugin } from "bun";
import { targets, type Target } from "./targets";

const ROOT = join(import.meta.dir, "..");
const DIST = join(ROOT, "dist");
const MODULES = join(ROOT, "node_modules");
const LICENSE_FILE = /^(LICENSE|PATENTS|AUTHORS|FFMPEG-SOURCE)/;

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

function copyLicenses(target: Target, folder: string): void {
  const packages = { opentui: `@opentui/core-${target.opentui}`, "seti-ui": "seti-ui" };
  for (const [name, packageName] of Object.entries(packages)) {
    const source = join(MODULES, packageName);
    for (const file of readdirSync(source).filter((each) => LICENSE_FILE.test(each))) {
      cpSync(join(source, file), join(folder, "licenses", name, file));
    }
  }
}

async function buildTarget(target: Target): Promise<void> {
  const folder = join(DIST, target.name);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });

  await Bun.build({
    entrypoints: [join(ROOT, "src/index.tsx")],
    minify: true,
    define: {
      "process.env.NODE_ENV": '"production"',
      ...(target.libc && { "process.env.OPENTUI_LIBC": JSON.stringify(target.libc) }),
    },
    plugins: [onlyTargetLibraries(target)],
    compile: {
      target: target.bun,
      outfile: join(folder, "oberon"),
      assets: [join(ROOT, "assets/welcome.mp4"), join(MODULES, "seti-ui/icons")],
      autoloadDotenv: false,
      autoloadBunfig: false,
    },
  });
  copyLicenses(target, folder);
}

const chosen = chosenTargets(Bun.argv.slice(2));
await $`bun install --frozen-lockfile ${"--os=*"} ${"--cpu=*"}`.cwd(ROOT).quiet();
for (const target of chosen) {
  await buildTarget(target);
  console.log(`dist/${target.name}`);
}
