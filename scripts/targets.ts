import type { WezTermPackage } from "./patched-wezterm";

export interface Target {
  name: string;
  bun: Bun.Build.CompileTarget;
  opentui: string;
  resvg: string;
  typescript: string;
  libc?: "glibc" | "musl";
  wezterm?: WezTermPackage;
}

export const targets: Target[] = [
  {
    name: "macos-arm64",
    bun: "bun-darwin-arm64",
    opentui: "darwin-arm64",
    resvg: "darwin-arm64",
    typescript: "darwin-arm64",
    wezterm: "macos-arm64",
  },
  {
    name: "macos-x64",
    bun: "bun-darwin-x64",
    opentui: "darwin-x64",
    resvg: "darwin-x64",
    typescript: "darwin-x64",
    wezterm: "macos-x64",
  },
  {
    name: "linux-x64",
    bun: "bun-linux-x64",
    opentui: "linux-x64",
    resvg: "linux-x64-gnu",
    typescript: "linux-x64",
    libc: "glibc",
    wezterm: "linux-x64",
  },
  {
    name: "linux-arm64",
    bun: "bun-linux-arm64",
    opentui: "linux-arm64",
    resvg: "linux-arm64-gnu",
    typescript: "linux-arm64",
    libc: "glibc",
    wezterm: "linux-arm64",
  },
  {
    name: "linux-x64-musl",
    bun: "bun-linux-x64-musl",
    opentui: "linux-x64-musl",
    resvg: "linux-x64-musl",
    typescript: "linux-x64",
    libc: "musl",
  },
  {
    name: "linux-arm64-musl",
    bun: "bun-linux-arm64-musl",
    opentui: "linux-arm64-musl",
    resvg: "linux-arm64-musl",
    typescript: "linux-arm64",
    libc: "musl",
  },
  {
    name: "windows-x64",
    bun: "bun-windows-x64",
    opentui: "win32-x64",
    resvg: "win32-x64-msvc",
    typescript: "win32-x64",
    wezterm: "windows",
  },
  {
    name: "windows-arm64",
    bun: "bun-windows-arm64",
    opentui: "win32-arm64",
    resvg: "win32-arm64-msvc",
    typescript: "win32-arm64",
    wezterm: "windows",
  },
];
