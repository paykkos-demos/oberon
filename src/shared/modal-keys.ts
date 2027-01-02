import type { BoxRenderable, KeyEvent, Renderable } from "@opentui/core";
import { focusedStop, type ModalFocus } from "./modal-focus";

const ENTER = ["return", "linefeed", "kpenter"];
const BACK = ["left", "up"];
const ON = ["right", "down"];

/** Moves the focus in reading order. What is inside another element, such as a button in a list, comes right after it. */
function moveFocus(modal: ModalFocus, step: 1 | -1, wraps: boolean): void {
  const { stops } = modal.getState();
  const boxes = new Set([...stops.values()].map(({ box }) => box.current));
  const place = (name: string) => {
    const box = stops.get(name)?.box.current;
    let outer: Renderable | null = box ?? null;
    for (let each = outer; each; each = each.parent) if (boxes.has(each as BoxRenderable)) outer = each;
    return [outer?.screenY ?? 0, outer?.screenX ?? 0, outer === box ? 0 : 1, box?.screenY ?? 0, box?.screenX ?? 0];
  };
  const compare = (a: string, b: string) => {
    const [first, second] = [place(a), place(b)];
    const index = first.findIndex((value, i) => value !== second[i]);
    return index < 0 ? 0 : first[index] - second[index];
  };
  const names = [...stops.keys()].filter((name) => !stops.get(name)?.disabled);
  names.sort(compare);
  if (names.length === 0) return;
  const focused = focusedStop(modal.getState());
  const index = names.findIndex((name) => stops.get(name) === focused);
  const next = index < 0 ? (step === 1 ? 0 : names.length - 1) : index + step;
  if (wraps) modal.setState({ chosen: names.at(next % names.length) });
  else if (next >= 0 && next < names.length) modal.setState({ chosen: names[next] });
}

/** Runs a key in a modal. Returns false if it is for the text field. */
export function handleModalKey(modal: ModalFocus, key: KeyEvent): boolean {
  if (!modal.getState().takesKeys()) return true;
  if (key.ctrl || key.super || key.meta || key.option) return false;
  const state = modal.getState();
  const stop = focusedStop(state);
  const stops = [...state.stops.values()].filter(({ disabled }) => !disabled);
  // A key that is still held since it opened the modal does not answer it.
  const press = (pressed: typeof stop | undefined) => {
    if (!key.repeated) pressed?.press?.();
    return true;
  };

  if (key.name === "tab") {
    moveFocus(modal, key.shift ? -1 : 1, true);
    return true;
  }
  if (key.name === "escape") return press(stops.find(({ isCancel }) => isCancel));
  if (stop?.onKey?.(key)) return true;
  if (stop?.isMultiline && ENTER.includes(key.name) && !key.shift) return false;
  // While the focused button is disabled, Enter does nothing.
  if (ENTER.includes(key.name)) return press(stop && !stop.press ? stops.find(({ isDefault }) => isDefault) : stop);
  if (stop?.fieldId !== undefined) return false;
  if (key.name === "space") return press(stop);
  if (!["left", "right"].includes(key.name) && state.scroll?.(key)) return true;
  if (BACK.includes(key.name)) moveFocus(modal, -1, false);
  else if (ON.includes(key.name)) moveFocus(modal, 1, false);
  return true;
}
