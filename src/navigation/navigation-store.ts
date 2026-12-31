import { create } from "zustand";
import type { NavigationTabId } from "./navigation-tabs";

export interface NavigationStore {
  /** Null while the panel is collapsed to its tabs. */
  activeTab: NavigationTabId | null;
  /** The tab that was pressed last. It stays while the panel is collapsed. */
  lastTab: NavigationTabId;
  /** Selects a tab, or deselects it if it is already active. */
  toggle: (tab: NavigationTabId) => void;
}

export const useNavigationStore = create<NavigationStore>((set) => ({
  activeTab: "files",
  lastTab: "files",
  toggle: (tab) => set((state) => ({ activeTab: state.activeTab === tab ? null : tab, lastTab: tab })),
}));

/** Agent mode has its own panels instead of the code editor, also while the navigation panel is collapsed. */
export const isAgentMode = ({ activeTab, lastTab }: NavigationStore) => (activeTab ?? lastTab) === "agent";
