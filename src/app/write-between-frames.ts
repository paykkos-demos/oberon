import type { CliRenderer } from "@opentui/core";

/** Writes a sequence to the terminal that OpenTUI has no function for. `take` runs once it can be written. */
export async function writeBetweenFrames(renderer: CliRenderer, take: () => string | undefined): Promise<void> {
  // A sequence in the middle of a frame would break the frame.
  do await renderer.idle();
  while (!renderer.isDestroyed && renderer.getSchedulerState().isRendering);
  const sequence = take();
  if (sequence !== undefined && !renderer.isDestroyed) process.stdout.write(sequence);
}
