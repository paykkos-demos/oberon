import { create } from "zustand";
import type { NavigationTabId } from "./navigation-tabs";

export interface NavigationStore {
  /** Null while the panel is collapsed to its tabs. */
  activeTab: NavigationTabId | null;
  /** Selects a tab, or deselects it if it is already active. */
  toggle: (tab: NavigationTabId) => void;
}

export const useNavigationStore = create<NavigationStore>((set) => ({
  activeTab: "files",
  toggle: (tab) => set((state) => ({ activeTab: state.activeTab === tab ? null : tab })),
}));
