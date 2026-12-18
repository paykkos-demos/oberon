/**
 * The view store: the single source of truth for which top-level view is active.
 *
 * The app has two views — the landing "welcome" screen and the "code-tree"
 * workspace — and exactly one is mounted at a time. This store owns that
 * routing state so no component keeps a private copy of it: the view a user
 * sees is read straight from here, and navigation is a single action.
 *
 * ## Why a store
 *
 * The active view is shared state: `App` renders one of the two views based on
 * it, and the welcome screen's "Continue" control (and the global key handler)
 * both change it. Keeping it in one store means every writer mutates the same
 * value and every reader sees the same value — there is no second copy to fall
 * out of sync.
 */
import { create } from "zustand";

/** The views the app can show, and the one it starts on. */
export type ViewId = "welcome" | "code-tree";

export interface ViewStore {
  /** The view currently mounted. */
  view: ViewId;
  /** Switch to another view. */
  navigate: (view: ViewId) => void;
}

/**
 * The view store: which top-level view is active, and the action that changes
 * it. Initial view is the welcome screen.
 */
export const useViewStore = create<ViewStore>((set) => ({
  view: "welcome",
  navigate: (view) => set({ view }),
}));

/** Read the active view without subscribing (for non-React callers, if any). */
export function getActiveView(): ViewId {
  return useViewStore.getState().view;
}