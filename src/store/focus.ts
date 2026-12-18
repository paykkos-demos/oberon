/**
 * The focus store: the single source of truth for which panel holds focus.
 *
 * The code-tree view is composed of two panels — the file tree and the code
 * editor — and exactly one is focused at a time. This store owns that focus
 * state so no component keeps a private copy of it: a panel's focus is read
 * straight from here, and giving a panel focus is a single action.
 *
 * ## Why a store
 *
 * Focus is shared state: the view renders both panels and decides which one is
 * focused, and each panel reports mouse interaction upward so the view can give
 * it focus. Keeping the focus in one store means the view and the panels read
 * and write the same value — there is no second copy to fall out of sync.
 */
import { create } from "zustand";

/** The panels that can hold focus, within the code-tree view. */
export type PanelId = "tree" | "editor";

export interface FocusStore {
  /** The panel that currently holds focus. */
  focused: PanelId;
  /** Give a panel focus. */
  setFocus: (panel: PanelId) => void;
}

/**
 * The focus store: which panel holds focus, and the action that changes it.
 * Initial focus is the file tree, matching the layout's default.
 */
export const useFocusStore = create<FocusStore>((set) => ({
  focused: "tree",
  setFocus: (panel) => set({ focused: panel }),
}));

/** Read the focused panel without subscribing (for non-React callers, if any). */
export function getFocusedPanel(): PanelId {
  return useFocusStore.getState().focused;
}