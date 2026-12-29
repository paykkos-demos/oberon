import type { Renderable, ScrollInfo } from "@opentui/core";

export function wheelDirection(event: { scroll?: ScrollInfo; modifiers?: { shift: boolean } }): ScrollInfo["direction"] | undefined {
  const direction = event.scroll?.direction;
  if (!direction || !event.modifiers?.shift) return direction;
  return direction === "up" ? "left" : direction === "down" ? "right" : direction === "right" ? "down" : "up";
}

const scrollTakers = new WeakMap<object, Renderable>();

export function scrollOnce(event: object, scroller: Renderable, scroll: () => boolean): void {
  for (let node = scrollTakers.get(event) ?? null; node; node = node.parent) {
    if (node === scroller) return;
  }
  if (scroll()) {
    scrollTakers.set(event, scroller);
  }
}
