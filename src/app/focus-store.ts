import { create } from "zustand";
import type { AgentPanelId } from "../agent/AgenticView";

export type PanelId = "navigation" | "editor" | AgentPanelId;

export interface FocusStore {
  focused: PanelId;
  setFocus: (panel: PanelId) => void;
}

export const useFocusStore = create<FocusStore>((set) => ({
  focused: "navigation",
  setFocus: (panel) => set({ focused: panel }),
}));
