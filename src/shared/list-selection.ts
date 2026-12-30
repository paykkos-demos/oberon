/** The selection of a list, with the rules of VS Code. Rows are known by an id, such as a path. */
export interface ListSelection {
  selected: ReadonlySet<string>;
  /** The row the keyboard acts on. */
  cursor: string | null;
  /** The fixed end of a range. */
  anchor: string | null;
}

export interface ClickModifiers {
  shift: boolean;
  /** Cmd on macOS, Ctrl elsewhere. */
  primary: boolean;
}

type Order = readonly string[];

export const NO_SELECTION: ListSelection = { selected: new Set(), cursor: null, anchor: null };

export const selectOnly = (id: string): ListSelection => ({ selected: new Set([id]), cursor: id, anchor: id });

export function toggleRow({ selected }: ListSelection, id: string): ListSelection {
  const next = new Set(selected);
  if (!next.delete(id)) next.add(id);
  return { selected: next, cursor: id, anchor: id };
}

/**
 * Selects from the anchor to a row. The block of selected rows around the anchor is replaced, so a
 * range can also shrink. Selected rows apart from that block stay.
 */
export function extendTo(state: ListSelection, id: string, order: Order): ListSelection {
  const anchor = state.anchor ?? state.cursor;
  const from = anchor === null ? -1 : order.indexOf(anchor);
  const to = order.indexOf(id);
  if (from === -1 || to === -1) return selectOnly(id);

  let [first, last] = [from, from];
  while (first > 0 && state.selected.has(order[first - 1])) first--;
  while (last < order.length - 1 && state.selected.has(order[last + 1])) last++;
  const [start, end] = [Math.min(from, to), Math.max(from, to)];
  const isSelected = (row: string, index: number) =>
    (index >= start && index <= end) || (state.selected.has(row) && (index < first || index > last));
  return { selected: new Set(order.filter(isSelected)), cursor: id, anchor };
}

export function clickRow(state: ListSelection, id: string, modifiers: ClickModifiers, order: Order): ListSelection {
  if (modifiers.shift) return extendTo(state, id, order);
  if (modifiers.primary) return toggleRow(state, id);
  return selectOnly(id);
}

/** The row `delta` rows away from the cursor, or the first or last one if there is no cursor. */
export function rowFromCursor({ cursor }: ListSelection, delta: number, order: Order): string | null {
  const current = cursor === null ? -1 : order.indexOf(cursor);
  const next = current === -1 && delta < 0 ? order.length - 1 : current + delta;
  return order[Math.max(0, Math.min(order.length - 1, next))] ?? null;
}

/** Drops selected rows that are gone or hidden, so that nothing invisible stays selected. */
export function keepVisible(state: ListSelection, order: Order): ListSelection {
  if (state.selected.size === 0) return state;
  const visible = new Set(order);
  const selected = new Set([...state.selected].filter((id) => visible.has(id)));
  return selected.size === state.selected.size ? state : { ...state, selected };
}
