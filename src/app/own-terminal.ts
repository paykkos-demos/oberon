import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

export interface OwnTerminal {
  program: string;
  settings: string;
}

export function findOwnTerminal(folder: string): OwnTerminal | undefined {
  const program = join(folder, "wezterm-gui");
  const settings = [join(folder, "wezterm.lua"), join(folder, "../Resources/wezterm.lua")].find(existsSync);
  return settings !== undefined && existsSync(program) ? { program, settings } : undefined;
}

export function moveToOwnTerminal(): void {
  if (!Bun.isStandaloneExecutable || process.platform === "win32") return;
  if (process.stdin.isTTY || process.stdout.isTTY) return;
  const terminal = findOwnTerminal(dirname(process.execPath));
  if (!terminal) return;
  const args = ["--config-file", terminal.settings, "start", "--always-new-process"];
  process.execve?.(terminal.program, [terminal.program, ...args], process.env);
}
