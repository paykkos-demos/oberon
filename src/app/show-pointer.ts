import type { CliRenderer, MousePointerStyle } from "@opentui/core";

/** iTerm2 only knows the names of the X11 pointers, which OpenTUI does not send. */
const ITERM_NAMES: Partial<Record<MousePointerStyle, string>> = {
  default: "left_ptr",
  pointer: "hand2",
  text: "xterm",
  "ew-resize": "sb_h_double_arrow",
  "ns-resize": "sb_v_double_arrow",
};

const isITerm = () => process.env.TERM_PROGRAM === "iTerm.app";
const waiting = new WeakMap<CliRenderer, string>();

const sequence = (name: string) => `\x1b]22;${name}\x1b\\`;

async function writeBetweenFrames(renderer: CliRenderer): Promise<void> {
  // A sequence in the middle of a frame would break the frame.
  do await renderer.idle();
  while (!renderer.isDestroyed && renderer.getSchedulerState().isRendering);
  const name = waiting.get(renderer);
  waiting.delete(renderer);
  if (name !== undefined && !renderer.isDestroyed) process.stdout.write(sequence(name));
}

export function showPointer(renderer: CliRenderer, style: MousePointerStyle): void {
  const name = isITerm() ? ITERM_NAMES[style] : undefined;
  if (name === undefined) {
    renderer.setMousePointer(style);
    return;
  }
  const isWaiting = waiting.has(renderer);
  waiting.set(renderer, name);
  if (!isWaiting) void writeBetweenFrames(renderer);
}

/** Gives iTerm2 its own pointer back. Call it when the renderer is closed. */
export function restorePointer(): void {
  if (isITerm()) process.stdout.write(sequence(""));
}
