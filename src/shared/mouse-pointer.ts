import type { MouseEvent, MousePointerStyle, Renderable } from "@opentui/core";

type PointerRule = MousePointerStyle | ((event: MouseEvent) => MousePointerStyle);

const rules = new WeakMap<Renderable, PointerRule>();

/** Decides how the mouse pointer looks over an element and everything in it. */
export function setPointer(element: Renderable | null, rule: PointerRule): void {
  if (element) rules.set(element, rule);
}

/** Refs that give an element its pointer. Without one, it has the regular arrow. */
export const handPointer = (element: Renderable | null) => setPointer(element, "pointer");
/** For an element that has another pointer at other times. */
export const arrowPointer = (element: Renderable | null) => setPointer(element, "default");
export const textPointer = (element: Renderable | null) => setPointer(element, "text");
export const sidewaysResizePointer = (element: Renderable | null) => setPointer(element, "ew-resize");
export const upDownResizePointer = (element: Renderable | null) => setPointer(element, "ns-resize");

/** The pointer for an event. The innermost element with a rule wins. */
export function pointerFor(event: MouseEvent): MousePointerStyle {
  for (let element = event.target; element; element = element.parent) {
    const rule = rules.get(element);
    if (rule) return typeof rule === "function" ? rule(event) : rule;
  }
  // Not "auto": some terminals do not know that name and would keep the last pointer.
  return "default";
}
