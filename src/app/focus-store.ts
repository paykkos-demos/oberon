import { create } from "zustand";

export type PanelId = "tree" | "editor";

export interface FocusStore {
  focused: PanelId;
  setFocus: (panel: PanelId) => void;
}

export const useFocusStore = create<FocusStore>((set) => ({
  focused: "tree",
  setFocus: (panel) => set({ focused: panel }),
}));

export function getFocusedPanel(): PanelId {
  return useFocusStore.getState().focused;
}
