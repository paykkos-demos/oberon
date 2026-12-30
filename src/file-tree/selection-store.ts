import { create } from "zustand";
import { NO_SELECTION, selectOnly, type ListSelection } from "../shared/list-selection";

export interface TreeReveal {
  path: string;
}

export interface SelectionState extends ListSelection {
  /** The row to scroll to. Each request is a new object, so the same row can be asked for again. */
  revealed: TreeReveal | null;
  reveal: (path: string) => void;
  /** Selects nothing, but keeps the cursor. */
  clear: () => void;
}

/** The selection of the file tree, by path. */
export const useSelectionStore = create<SelectionState>((set) => ({
  ...NO_SELECTION,
  revealed: null,
  reveal: (path) => set({ ...selectOnly(path), revealed: { path } }),
  clear: () => set(({ cursor }) => ({ ...NO_SELECTION, cursor })),
}));
