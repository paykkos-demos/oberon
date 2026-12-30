import type { CliRenderer } from "@opentui/core";

const FALLBACK = { width: 10, height: 20 };

/** The size of one terminal cell in pixels, or a usual one if the terminal does not tell. */
export function cellSize(renderer: CliRenderer): { width: number; height: number } {
  const { resolution, terminalWidth, terminalHeight } = renderer;
  if (!resolution || !resolution.width || !resolution.height || !terminalWidth || !terminalHeight) return FALLBACK;
  return { width: resolution.width / terminalWidth, height: resolution.height / terminalHeight };
}
