import { create } from "zustand";

export type PanelId = "navigation" | "editor";

export interface FocusStore {
  focused: PanelId;
  setFocus: (panel: PanelId) => void;
}

export const useFocusStore = create<FocusStore>((set) => ({
  focused: "navigation",
  setFocus: (panel) => set({ focused: panel }),
}));
