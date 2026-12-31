import { create } from "zustand";
import { clampHighlight, wrapHighlight } from "../menus/highlight";
import { useAgentStore } from "./agent-store";

export interface ModelMenuAnchor {
  x: number;
  y: number;
  width: number;
}

export interface ModelMenuStore {
  open: boolean;
  /** The place of the field that the menu belongs to. */
  anchor: ModelMenuAnchor;
  highlightedIndex: number;
  /** Opens with the chosen model highlighted. */
  openMenu: (anchor: ModelMenuAnchor) => void;
  closeMenu: () => void;
  moveHighlight: (delta: number) => void;
  setHighlight: (index: number) => void;
  /** Chooses the highlighted model. */
  activate: () => void;
}

const models = () => useAgentStore.getState().models;

export const useModelMenuStore = create<ModelMenuStore>((set, get) => ({
  open: false,
  anchor: { x: 0, y: 0, width: 0 },
  highlightedIndex: 0,

  openMenu: (anchor) => {
    const { modelKey } = useAgentStore.getState();
    const chosen = models().findIndex((model) => model.key === modelKey);
    set({ open: models().length > 0, anchor, highlightedIndex: Math.max(0, chosen) });
  },

  closeMenu: () => set({ open: false }),

  moveHighlight: (delta) =>
    set((state) => ({ highlightedIndex: wrapHighlight(state.highlightedIndex + delta, models().length) })),

  setHighlight: (index) => set({ highlightedIndex: clampHighlight(index, models().length) }),

  activate: () => {
    const model = models()[get().highlightedIndex];
    if (model) useAgentStore.getState().selectModel(model.key);
    set({ open: false });
  },
}));

// The menu must not stay open without its models.
useAgentStore.subscribe(({ status }) => {
  if (status !== "connected" && useModelMenuStore.getState().open) useModelMenuStore.getState().closeMenu();
});
