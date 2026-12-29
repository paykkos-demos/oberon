import { create } from "zustand";

export type ViewId = "welcome" | "code-tree";

export interface ViewStore {
  view: ViewId;
  navigate: (view: ViewId) => void;
}

export const useViewStore = create<ViewStore>((set) => ({
  view: "welcome",
  navigate: (view) => set({ view }),
}));

export function getActiveView(): ViewId {
  return useViewStore.getState().view;
}
