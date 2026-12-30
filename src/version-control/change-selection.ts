import type { KeyEvent } from "@opentui/core";
import { create } from "zustand";
import { clickRow, NO_SELECTION, type ClickModifiers, type ListSelection } from "../shared/list-selection";
import { selectionAfterKey } from "../shared/selection-keys";

/** The selection in the list of changed files, by the key of the row. Group rows are never selected. */
export const useChangeSelectionStore = create<ListSelection>(() => NO_SELECTION);

export function handleChangeClick(key: string, modifiers: ClickModifiers, order: readonly string[]): void {
  useChangeSelectionStore.setState((state) => clickRow(state, key, modifiers, order));
}

export function handleEmptyChangeClick(): void {
  useChangeSelectionStore.setState(NO_SELECTION);
}

export function handleChangeKey(key: KeyEvent, order: readonly string[]): boolean {
  const next = selectionAfterKey(key, useChangeSelectionStore.getState(), order);
  if (next) useChangeSelectionStore.setState(next);
  return next !== null;
}
