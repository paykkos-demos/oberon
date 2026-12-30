import { create } from "zustand";
import { DEFAULT_NAVIGATION_WIDTH } from "../shared/layout";

export interface NavigationWidthStore {
  /** The width the user chose. The screen may be too small for it, see `fitNavigationWidth`. */
  navigationWidth: number;
  setNavigationWidth: (width: number) => void;
}

export const useNavigationWidthStore = create<NavigationWidthStore>((set) => ({
  navigationWidth: DEFAULT_NAVIGATION_WIDTH,
  setNavigationWidth: (navigationWidth) => set({ navigationWidth }),
}));
