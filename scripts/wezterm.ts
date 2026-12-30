import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { onlyArchitecture, readDeb, readZip } from "./archives";
import { readPatchedProgram, type WezTermPackage } from "./patched-wezterm";
import { copyWindowsResources } from "./windows-app";

export const VERSION = "20240203-110809-5046fc22";
const RELEASE = `https://github.com/wezterm/wezterm/releases/download/${VERSION}`;
const CACHE = join(import.meta.dir, "../node_modules/.cache/wezterm");

const downloads = {
  macos: {
    file: `WezTerm-macos-${VERSION}.zip`,
    sha256: "e77388cad55f2e9da95a220a89206a6c58f865874a629b7c3ea3c162f5692224",
  },
  windows: {
    file: `WezTerm-windows-${VERSION}.zip`,
    sha256: "57e5d03b585303d81e8b8e96d1230362852eb39aca92b3b29c7a42cfb82f9ac4",
  },
  "linux-x64": {
    file: `wezterm-${VERSION}.Ubuntu22.04.deb`,
    sha256: "86358dab5794a4fb63f7c91dd68d4fdc3da58faad648a58fc77d2bd51c7b0686",
  },
  "linux-arm64": {
    file: `wezterm-${VERSION}.Ubuntu22.04.arm64.deb`,
    sha256: "3e64e618601f254795f7d18a41d8dda27092ddc4e7f91e017492156c48f9798b",
  },
};

const WINDOWS_FILES = [
  "wezterm-gui.exe",
  "conpty.dll",
  "OpenConsole.exe",
  "libEGL.dll",
  "libGLESv2.dll",
  "mesa/opengl32.dll",
];

async function download(name: keyof typeof downloads): Promise<Uint8Array> {
  const { file, sha256 } = downloads[name];
  const cached = Bun.file(join(CACHE, file));
  const matches = (bytes: Uint8Array) => new Bun.CryptoHasher("sha256").update(bytes).digest("hex") === sha256;

  if (await cached.exists()) {
    const bytes = await cached.bytes();
    if (matches(bytes)) return bytes;
  }
  console.log(`Downloading ${file}`);
  const response = await fetch(`${RELEASE}/${file}`);
  if (!response.ok) throw new Error(`Downloading ${file} failed: ${response.status}`);
  const bytes = await response.bytes();
  if (!matches(bytes)) throw new Error(`${file} does not have the expected checksum`);
  mkdirSync(CACHE, { recursive: true });
  await Bun.write(cached, bytes);
  return bytes;
}

function pick(files: Map<string, Uint8Array>, name: string): Uint8Array {
  const match = [...files].find(([path]) => path.endsWith(`/${name}`));
  if (!match) throw new Error(`WezTerm's download has no ${name}`);
  return match[1];
}

export async function wezTermFiles(name: WezTermPackage): Promise<Map<string, Uint8Array>> {
  const patched = await readPatchedProgram(name);
  if (name === "windows") {
    const release = readZip(await download("windows"));
    const files = new Map(WINDOWS_FILES.map((file) => [file, pick(release, file)]));
    const program = "wezterm-gui.exe";
    if (patched) files.set(program, copyWindowsResources(pick(release, program), patched));
    return files;
  }
  if (patched) return new Map([["wezterm-gui", patched]]);
  if (name === "linux-x64" || name === "linux-arm64") {
    return new Map([["wezterm-gui", pick(await readDeb(await download(name)), "wezterm-gui")]]);
  }
  const program = pick(readZip(await download("macos")), "wezterm-gui");
  return new Map([["wezterm-gui", onlyArchitecture(program, name === "macos-x64" ? "x64" : "arm64")]]);
}
