import { dirname, join } from "node:path";
import type { Target } from "./targets";

export interface Layout {
  program: string;
  terminal: string;
  settings: string;
  typescript: string;
  licenses: string;
  macApp?: string;
}

export function layoutFor(target: Target, folder: string): Layout {
  if (target.name.startsWith("macos")) {
    const macApp = join(folder, "Oberon.app");
    const resources = join(macApp, "Contents/Resources");
    return {
      program: join(macApp, "Contents/MacOS/oberon"),
      terminal: join(macApp, "Contents/MacOS"),
      settings: join(resources, "wezterm.lua"),
      typescript: join(resources, "typescript"),
      licenses: join(resources, "licenses"),
      macApp,
    };
  }
  const program = target.name.startsWith("windows") ? join(folder, "bin/oberon") : join(folder, "oberon");
  return {
    program,
    terminal: folder,
    settings: join(folder, "wezterm.lua"),
    typescript: join(dirname(program), "typescript"),
    licenses: join(folder, "licenses"),
  };
}
