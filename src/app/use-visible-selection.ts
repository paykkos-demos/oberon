import { useEffect } from "react";
import type { StoreApi } from "zustand";
import { keepVisible, type ListSelection } from "../shared/list-selection";

/** Deselects the rows that leave a list, such as those in a folder that is closed. */
export function useVisibleSelection(store: Pick<StoreApi<ListSelection>, "setState">, order: readonly string[]): void {
  useEffect(() => store.setState((state) => keepVisible(state, order)), [store, order]);
}
