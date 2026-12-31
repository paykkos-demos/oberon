import { useState } from "react";
import { parseColor, RGBA } from "@opentui/core";
import { useAnimationTick } from "@opentui/react";
import { palette } from "./theme";

const LAMP = "■";
const FRAMES_PER_SECOND = 16;
/** How long the light takes to the other end and back. */
const LAP_MS = 1400;
/** How long a lamp fades after the light has left it, as a share of a lap. */
const TAIL = 0.35;
const UNLIT = 0.1;

/** The brightness of every lamp, from 0 to 1. `lap` is the time in laps, so lights of any length are at the same place. */
export function lampShades(lap: number, count: number): number[] {
  return Array.from({ length: count }, (_, lamp) => {
    // The light passes each lamp on its way there and on its way back.
    const passes = [lamp / (count - 1) / 2, 1 - lamp / (count - 1) / 2];
    const age = Math.min(...passes.map((pass) => (((lap - pass) % 1) + 1) % 1));
    return Math.max(UNLIT, Math.max(0, 1 - age / TAIL) ** 1.5);
  });
}

function mix(from: RGBA, to: RGBA, share: number): RGBA {
  const part = (a: number, b: number) => a + (b - a) * share;
  return RGBA.fromValues(part(from.r, to.r), part(from.g, to.g), part(from.b, to.b), 1);
}

interface WorkingLightProps {
  /** The number of lamps, which take a cell each. */
  count: number;
  surface: string;
}

/** A light that runs back and forth with a fading tail, while something is going on. */
export function WorkingLight({ count, surface }: WorkingLightProps) {
  // All lights read the same clock, which keeps them in step.
  const [now, setNow] = useState(() => performance.now());
  useAnimationTick(FRAMES_PER_SECOND, () => setNow(performance.now()));
  const [dark, bright] = [parseColor(surface), parseColor(palette.accent)];

  return (
    <box flexDirection="row" flexShrink={0} height={1}>
      {lampShades(now / LAP_MS, count).map((shade, lamp) => (
        <text key={lamp} fg={mix(dark, bright, shade)} selectable={false}>
          {LAMP}
        </text>
      ))}
    </box>
  );
}
