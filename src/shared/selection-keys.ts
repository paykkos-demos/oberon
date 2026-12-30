import type { KeyEvent } from "@opentui/core";
import { extendTo, NO_SELECTION, rowFromCursor, toggleRow, type ListSelection } from "./list-selection";
import { isPrimaryKey } from "./primary-modifier";

function targetOf(key: KeyEvent, state: ListSelection, order: readonly string[]): string | null {
  if (key.name === "up") return rowFromCursor(state, -1, order);
  if (key.name === "down") return rowFromCursor(state, 1, order);
  return (key.name === "home" ? order[0] : order.at(-1)) ?? null;
}

/** The selection after a key, or null if the key has nothing to do with it. */
export function selectionAfterKey(key: KeyEvent, state: ListSelection, order: readonly string[]): ListSelection | null {
  switch (key.name) {
    case "up":
    case "down":
    case "home":
    case "end": {
      const target = targetOf(key, state, order);
      if (target === null) return state;
      return key.shift ? extendTo(state, target, order) : { ...state, cursor: target };
    }
    case "space":
      return state.cursor === null ? state : toggleRow(state, state.cursor);
    case "a":
      return isPrimaryKey(key) ? { ...state, selected: new Set(order) } : null;
    case "escape":
      return { ...NO_SELECTION, cursor: state.cursor };
    default:
      return null;
  }
}
