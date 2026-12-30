import { create } from "zustand";
import { DEFAULT_TREE_WIDTH } from "../shared/layout";

export interface TreeWidthStore {
  /** The width the user chose. The screen may be too small for it, see `fitTreeWidth`. */
  treeWidth: number;
  setTreeWidth: (width: number) => void;
}

export const useTreeWidthStore = create<TreeWidthStore>((set) => ({
  treeWidth: DEFAULT_TREE_WIDTH,
  setTreeWidth: (treeWidth) => set({ treeWidth }),
}));
