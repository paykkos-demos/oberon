import { join } from "node:path";
import type { Target } from "./targets";

export interface Layout {
  program: string;
  terminal: string;
  settings: string;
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
      licenses: join(resources, "licenses"),
      macApp,
    };
  }
  return {
    program: target.name.startsWith("windows") ? join(folder, "bin/oberon") : join(folder, "oberon"),
    terminal: folder,
    settings: join(folder, "wezterm.lua"),
    licenses: join(folder, "licenses"),
  };
}
